import { Route, Routes } from 'react-router-dom';

import { AppLayout } from './components/app-layout';
import { ProtectedRoute } from './components/protected-route';
import { AcceptInvitePage } from './pages/accept-invite';
import { AlertsPage } from './pages/alerts';
import { AuditPage } from './pages/audit';
import { DashboardPage } from './pages/dashboard';
import { InventoryPage } from './pages/inventory';
import { LoginPage } from './pages/login';
import { MovementsPage } from './pages/movements';
import { NotFoundPage } from './pages/not-found';
import { ProductDetailPage } from './pages/product-detail';
import { ProductsPage } from './pages/products';
import { SettingsPage } from './pages/settings';
import { SignupPage } from './pages/signup';
import { TeamPage } from './pages/team';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/invites/accept" element={<AcceptInvitePage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/movements" element={<MovementsPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/audit" element={<AuditPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
