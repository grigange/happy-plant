import { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './routes/Layout';
import Overview from './routes/Overview';

// Code-split the heavy route: three.js + uPlot only load when you open a plant,
// keeping the Overview landing page lean.
const PlantDashboard = lazy(() => import('./routes/PlantDashboard'));
const Settings = lazy(() => import('./routes/Settings'));

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="plant/:id" element={<PlantDashboard />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
