import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Login from './pages/Login';
import Analytics from './pages/Analytics';
import Orders from './pages/Orders';
import Products from './pages/Products';
import Clients from './pages/Clients';
import Promotions from './pages/Promotions';
import Managers from './pages/Managers';
import Sync from './pages/Sync';
import PriceUpload from './pages/PriceUpload';
import Layout from './components/Layout';

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/manager/login" element={<Login />} />
          <Route path="/manager" element={<Layout />}>
            <Route index element={<Orders />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="orders" element={<Orders />} />
            <Route path="products" element={<Products />} />
            <Route path="clients" element={<Clients />} />
            <Route path="promotions" element={<Promotions />} />
            <Route path="managers" element={<Managers />} />
            <Route path="sync" element={<Sync />} />
            <Route path="price-upload" element={<PriceUpload />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
