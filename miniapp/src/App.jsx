import { Redirect, Route, Switch } from 'wouter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthGate from './components/AuthGate';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Catalog from './pages/Catalog';
import Cart from './pages/Cart';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Profile from './pages/Profile';

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>
        <div className="min-h-dvh pb-24">
          <Switch>
            <Route path="/"><Home /></Route>
            <Route path="/catalog"><Catalog /></Route>
            <Route path="/cart"><Cart /></Route>
            <Route path="/orders"><Orders /></Route>
            <Route path="/order/:id"><OrderDetail /></Route>
            <Route path="/profile"><Profile /></Route>
            <Route><Redirect to="/" replace /></Route>
          </Switch>
          <Navbar />
        </div>
      </AuthGate>
    </QueryClientProvider>
  );
}
