import { safeSetItem } from './utils/storage';
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import Layout from './components/Layout';
import { AuthState, Socio, UserRole } from './types';
import { firebaseService } from './services/firebaseService';
import { ToastProvider } from './context/ToastContext';
import { ModalProvider } from './context/ModalContext';
import { ConfirmProvider } from './components/ConfirmProvider';
import { ClubDataProvider, useClubData } from './context/ClubDataContext';
import ErrorBoundary from './components/ErrorBoundary';
import { env } from './config/env';
import { hasAdminAccess } from './config/modules';

import { lazyWithRetry } from './utils/lazyRetry';

// Lazy loading views with automatic recovery for production deployments
const Home = lazyWithRetry(() => import('./views/Home'), 'Home');
const Login = lazyWithRetry(() => import('./views/Login'), 'Login');
const Dashboard = lazyWithRetry(() => import('./views/Dashboard'), 'Dashboard');
const Actas = lazyWithRetry(() => import('./views/Actas'), 'Actas');
const Socios = lazyWithRetry(() => import('./views/Socios'), 'Socios');
const Galeria = lazyWithRetry(() => import('./views/Galeria'), 'Galeria');
const Historia = lazyWithRetry(() => import('./views/Historia'), 'Historia');
const Estatutos = lazyWithRetry(() => import('./views/Estatutos'), 'Estatutos');
const Calendario = lazyWithRetry(() => import('./views/Calendario'), 'Calendario');
const SuperAdmin = lazyWithRetry(() => import('./views/SuperAdmin'), 'SuperAdmin');
const ProponerSocio = lazyWithRetry(() => import('./views/ProponerSocio'), 'ProponerSocio');
const Donar = lazyWithRetry(() => import('./views/Donar'), 'Donar');
const Solicitudes = lazyWithRetry(() => import('./views/Solicitudes'), 'Solicitudes');
const FichaEvaluacion = lazyWithRetry(() => import('./views/FichaEvaluacion').then(m => ({ default: m.FichaEvaluacion })), 'FichaEvaluacion');
const EvaluacionCompartida = lazyWithRetry(() => import('./views/EvaluacionCompartida').then(m => ({ default: m.EvaluacionCompartida })), 'EvaluacionCompartida');
const ConfirmarInvitacion = lazyWithRetry(() => import('./views/ConfirmarInvitacion'), 'ConfirmarInvitacion');
const RetencionSocios = lazyWithRetry(() => import('./views/RetencionSocios'), 'RetencionSocios');
const Convencion = lazyWithRetry(() => import('./views/Convencion'), 'Convencion');
const PaseConvencion = lazyWithRetry(() => import('./views/PaseConvencion'), 'PaseConvencion');
const CompletarFichaSocio = lazyWithRetry(() => import('./views/CompletarFichaSocio'), 'CompletarFichaSocio');
const PublicPagoCuota = lazyWithRetry(() => import('./views/PublicPagoCuota').then(m => ({ default: m.PublicPagoCuota })), 'PublicPagoCuota');
const RequerimientoPublico = lazyWithRetry(() => import('./views/RequerimientoPublico'), 'RequerimientoPublico');
const AgendaPublica = lazyWithRetry(() => import('./views/AgendaPublica').then(m => ({ default: m.AgendaPublica })), 'AgendaPublica');
const NeveraPublica = lazyWithRetry(() => import('./views/NeveraPublica').then(m => ({ default: m.NeveraPublica })), 'NeveraPublica');
const ProgramaFuturo = lazyWithRetry(() => import('./views/ProgramaFuturo'), 'ProgramaFuturo');
const Herramientas = lazyWithRetry(() => import('./views/Herramientas'), 'Herramientas');
const HerramientasDiabetes = lazyWithRetry(() => import('./views/HerramientasDiabetes'), 'HerramientasDiabetes');
const CensoSocio = lazyWithRetry(() => import('./views/CensoSocio'), 'CensoSocio');

// Component to synchronize authenticated user session in real-time with Firestore socios collection
interface UserSessionSyncProps {
  auth: AuthState;
  onUpdateUser: (updatedUser: Socio) => void;
}

const hasSocioChanged = (a: Socio, b: Socio): boolean => {
  if (
    a.id !== b.id ||
    a.nombre !== b.nombre ||
    a.correo !== b.correo ||
    a.telefono !== b.telefono ||
    a.puesto !== b.puesto ||
    a.rol !== b.rol ||
    a.estadoCuotas !== b.estadoCuotas ||
    a.montoPendiente !== b.montoPendiente ||
    a.qrToken !== b.qrToken ||
    a.fechaNacimiento !== b.fechaNacimiento ||
    a.fechaEdicion !== b.fechaEdicion ||
    a.codigoSocio !== b.codigoSocio ||
    a.estadoCenso !== b.estadoCenso ||
    a.foto !== b.foto
  ) {
    return true;
  }
  const pagosA = a.pagos || [];
  const pagosB = b.pagos || [];
  if (pagosA.length !== pagosB.length) return true;
  return JSON.stringify(pagosA) !== JSON.stringify(pagosB);
};

const UserSessionSync: React.FC<UserSessionSyncProps> = ({ auth, onUpdateUser }) => {
  const { socios } = useClubData();

  const isPlaceholderPhoto = (url?: string) => !url || url.startsWith('https://picsum.photos');

  useEffect(() => {
    if (auth.isAuthenticated && auth.user && socios.length > 0) {
      const currentId = auth.user.id;
      const currentCorreo = auth.user.correo;
      const matchingSocio = socios.find(
        s => s.id === currentId || (currentCorreo && s.correo && s.correo.toLowerCase() === currentCorreo.toLowerCase())
      );
      if (matchingSocio) {
        // Nunca degradar la foto real de la sesión a un placeholder
        if (isPlaceholderPhoto(matchingSocio.foto) && !isPlaceholderPhoto(auth.user.foto)) {
          return;
        }

        // Si la sesión local tiene una foto recién actualizada (data:image) y Firestore aún no la refleja, no sobreescribir
        if (auth.user.foto?.startsWith('data:image') && matchingSocio.foto !== auth.user.foto) {
          return;
        }

        // Si la sesión local tiene fecha de edición más reciente, no sobreescribir
        if (auth.user.fechaEdicion && matchingSocio.fechaEdicion) {
          if (new Date(auth.user.fechaEdicion).getTime() > new Date(matchingSocio.fechaEdicion).getTime()) {
            return;
          }
        }

        if (hasSocioChanged(matchingSocio, auth.user)) {
          onUpdateUser(matchingSocio);
        }
      }
    }
  }, [socios, auth.isAuthenticated, auth.user, onUpdateUser]);

  return null;
};

// ProtectedRoute moved outside of App to resolve typing errors and improve performance
interface ProtectedRouteProps {
  children: React.ReactNode;
  isAuthenticated: boolean;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, isAuthenticated }) => {
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const App: React.FC = () => {
  const [auth, setAuth] = useState<AuthState>(() => {
    try {
      const savedAuth = localStorage.getItem('club_leones_auth');
      if (savedAuth) {
        return JSON.parse(savedAuth);
      }
    } catch (e) {
      console.error("Error reading auth from localStorage", e);
    }
    return {
      user: null,
      isAuthenticated: false,
    };
  });

  useEffect(() => {
    if (auth.isAuthenticated && auth.user) {
      const refreshUserSession = async () => {
        try {
          const freshUser = await firebaseService.getSocioByIdOrEmail(auth.user?.id, auth.user?.correo);
          if (freshUser) {
            // Compare stringified versions to avoid unnecessary updates
            if (JSON.stringify(freshUser) !== JSON.stringify(auth.user)) {
              handleUpdateUser(freshUser);
            }
          }
        } catch (e) {
          console.error("Error refreshing user session on load:", e);
        }
      };
      refreshUserSession();
    }
  }, [auth.isAuthenticated]);

  const handleLogin = (user: Socio, accessToken?: string) => {
    const newAuth = { user, isAuthenticated: true, accessToken };
    setAuth(newAuth);
    safeSetItem('club_leones_auth', JSON.stringify(newAuth));
  };

  const handleUpdateUser = (updatedUser: Socio) => {
    setAuth(prev => {
      const newAuth = { ...prev, user: updatedUser };
      safeSetItem('club_leones_auth', JSON.stringify(newAuth));
      return newAuth;
    });
  };

  const handleLogout = () => {
    setAuth({ user: null, isAuthenticated: false, accessToken: undefined });
    localStorage.removeItem('club_leones_auth');
  };

  return (
    <GoogleOAuthProvider clientId={env.googleClientId}>
      <ModalProvider>
        <ToastProvider>
          <ConfirmProvider>
          <ErrorBoundary>
            <ClubDataProvider isAuthenticated={auth.isAuthenticated}>
              <UserSessionSync auth={auth} onUpdateUser={handleUpdateUser} />
              <Router>
              <Layout auth={auth} onLogout={handleLogout}>
                <Suspense fallback={
                  <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50/50">
                    <div className="w-12 h-12 border-4 border-blue-900 border-t-transparent rounded-full animate-spin shadow-lg"></div>
                    <p className="mt-4 text-blue-900 font-bold animate-pulse">Cargando...</p>
                  </div>
                }>
                  <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Home />} />
              <Route path="/actividades" element={<Calendario accessToken={auth.accessToken} isAuthenticated={auth.isAuthenticated} />} />
              <Route path="/galeria" element={<Galeria />} />
              <Route path="/historia" element={<Historia />} />
              <Route path="/convencion" element={<Convencion />} />
              <Route
                path="/socios"
                element={
                  <ProtectedRoute isAuthenticated={auth.isAuthenticated}>
                    <Socios user={auth.user} />
                  </ProtectedRoute>
                }
              />
              <Route path="/proponer-socio" element={<ProponerSocio />} />
              <Route path="/donar" element={<Donar />} />
              <Route path="/solicitudes" element={<Solicitudes user={auth.user} />} />
              <Route path="/ficha-evaluacion/:id" element={<FichaEvaluacion />} />
              <Route path="/evaluacion-compartida" element={<EvaluacionCompartida />} />
              <Route path="/confirmar-invitacion/:id" element={<ConfirmarInvitacion />} />
              <Route path="/programas/futuro" element={<ProgramaFuturo />} />
              <Route path="/futuro" element={<Navigate to="/programas/futuro" replace />} />
              <Route path="/herramientas" element={<Herramientas />} />
              <Route path="/herramientas/diabetes" element={<HerramientasDiabetes />} />
              <Route path="/completar-ficha-socio/:id" element={<CompletarFichaSocio />} />
              <Route path="/pago-cuota" element={<PublicPagoCuota />} />
              <Route path="/convocatoria/:id" element={<RequerimientoPublico />} />
              <Route path="/agenda-publica/:id" element={<AgendaPublica />} />
              <Route path="/nevera" element={<NeveraPublica />} />
              <Route path="/censo" element={<CensoSocio />} />
              <Route path="/pase" element={<PaseConvencion />} />
              <Route path="/pase/:folio" element={<PaseConvencion />} />

              <Route path="/login" element={auth.isAuthenticated ? <Navigate to="/dashboard" /> : <Login onLogin={handleLogin} />} />

              {/* Protected Routes */}
              <Route
                path="/estatutos"
                element={
                  <ProtectedRoute isAuthenticated={auth.isAuthenticated}>
                    <Estatutos accessToken={auth.accessToken} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/retencion"
                element={
                  <ProtectedRoute isAuthenticated={auth.isAuthenticated}>
                    <RetencionSocios />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute isAuthenticated={auth.isAuthenticated}>
                    <Dashboard user={auth.user!} onUpdateUser={handleUpdateUser} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={<AdminProtectedRoute auth={auth} onUpdateUser={handleUpdateUser} />}
              />
              <Route
                path="/actas"
                element={
                  <ProtectedRoute isAuthenticated={auth.isAuthenticated}>
                    <Actas accessToken={auth.accessToken} />
                  </ProtectedRoute>
                }
              />
                  </Routes>
                </Suspense>
              </Layout>
            </Router>
          </ClubDataProvider>
        </ErrorBoundary>
        </ConfirmProvider>
      </ToastProvider>
      </ModalProvider>
    </GoogleOAuthProvider>
  );
};

const AdminProtectedRoute: React.FC<{ auth: AuthState; onUpdateUser: (u: Socio) => void }> = ({ auth, onUpdateUser }) => {
  const { rolesConfig } = useClubData();
  const canAccess = auth.isAuthenticated && hasAdminAccess(auth.user?.rol, rolesConfig);
  if (!canAccess) {
    return <Navigate to={auth.isAuthenticated ? '/dashboard' : '/login'} replace />;
  }
  return <SuperAdmin user={auth.user!} onUpdateUser={onUpdateUser} />;
};

export default App;
