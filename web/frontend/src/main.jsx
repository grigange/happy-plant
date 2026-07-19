import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import 'uplot/dist/uPlot.min.css';
import './styles/index.css';

// Note: no <StrictMode> — it double-mounts effects in dev, which would churn
// the WebGL context / uPlot instance. Our cleanup is correct either way, but a
// single mount keeps dev honest to prod for the imperative canvas.
ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
