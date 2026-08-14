import { Redirect, Route, Switch } from 'wouter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Login from './pages/Login';
import Analytics from './pages/Analytics';
import Orders from './pages/Orders';
import Products from './pages/Products';
import Clients from './pages/Clients';
import Managers from './pages/Managers';
import PriceUpload from './pages/PriceUpload';
import Layout from './components/Layout';
import { RequireAdmin, RequireManager } from './components/ManagerSession';

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Switch>
        <Route path="/manager/login"><Login /></Route>
        <Route path="/manager/analytics"><ManagerPage><Analytics /></ManagerPage></Route>
        <Route path="/manager/orders"><ManagerPage><Orders /></ManagerPage></Route>
        <Route path="/manager/products"><ManagerPage><Products /></ManagerPage></Route>
        <Route path="/manager/clients"><ManagerPage><Clients /></ManagerPage></Route>
        <Route path="/manager/managers"><ManagerPage admin><Managers /></ManagerPage></Route>
        <Route path="/manager/price-upload"><ManagerPage admin><PriceUpload /></ManagerPage></Route>
        <Route path="/manager"><Redirect to="/manager/orders" replace /></Route>
        <Route><Redirect to="/manager/login" replace /></Route>
      </Switch>
    </QueryClientProvider>
  );
}

function ManagerPage({ admin = false, children }) {
  return (
    <RequireManager>
      <Layout>
        {admin ? <RequireAdmin>{children}</RequireAdmin> : children}
      </Layout>
    </RequireManager>
  );
}
