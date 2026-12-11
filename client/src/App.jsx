import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import AuthPage from './pages/AuthPage.jsx';
import { ForgotPassword, ResetPassword } from './pages/PasswordPages.jsx';
import InvitePage from './pages/InvitePage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Sell from './pages/Sell.jsx';
import Products from './pages/Products.jsx';
import ProductDetail from './pages/ProductDetail.jsx';
import AddStock from './pages/AddStock.jsx';
import Import from './pages/Import.jsx';
import Reports from './pages/Reports.jsx';
import Notifications from './pages/Notifications.jsx';
import Stores from './pages/Stores.jsx';

export default function App() {
  const { user, ready } = useAuth();

  if (!ready) return <p className="boot">Loading…</p>;

  if (!user) {
    return (
      <Routes>
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/invite" element={<InvitePage />} />
        <Route path="*" element={<AuthPage key="login" mode="login" />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/invite" element={<InvitePage />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="sell" element={<Sell />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:id" element={<ProductDetail />} />
        <Route path="stock/new" element={<AddStock />} />
        <Route path="import" element={<Import />} />
        <Route path="reports" element={<Reports />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="stores" element={<Stores />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
