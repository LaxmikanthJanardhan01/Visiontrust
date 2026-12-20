import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from '../components/Toast';
import { DemoStateProvider } from './DemoStateContext';
import { AppRoutes } from './routes';
import { ThemeProvider } from './ThemeContext';
import { ToastProvider } from './ToastContext';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <DemoStateProvider>
          <BrowserRouter>
            <AppRoutes />
            <ToastContainer />
          </BrowserRouter>
        </DemoStateProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
