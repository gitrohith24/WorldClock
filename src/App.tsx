import React, { Suspense, lazy, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { Layout } from './components/Layout';
import { IntroSlideshow } from './components/IntroSlideshow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteLoader } from './components/RouteLoader';

// Route-level code splitting for all 18 page modules
const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const GlobeSpace = lazy(() =>
  import('./pages/GlobeSpace').then((m) => ({ default: m.GlobeSpace }))
);
const WorldMap = lazy(() =>
  import('./pages/WorldMap').then((m) => ({ default: m.WorldMap }))
);
const Weather = lazy(() =>
  import('./pages/Weather').then((m) => ({ default: m.Weather }))
);
const Astronomy = lazy(() =>
  import('./pages/Astronomy').then((m) => ({ default: m.Astronomy }))
);
const CityExplorer = lazy(() =>
  import('./pages/CityExplorer').then((m) => ({ default: m.CityExplorer }))
);
const DayNight = lazy(() =>
  import('./pages/DayNight').then((m) => ({ default: m.DayNight }))
);
const Converter = lazy(() =>
  import('./pages/Converter').then((m) => ({ default: m.Converter }))
);
const TimeComparison = lazy(() =>
  import('./pages/TimeComparison').then((m) => ({ default: m.TimeComparison }))
);
const MeetingPlanner = lazy(() =>
  import('./pages/MeetingPlanner').then((m) => ({ default: m.MeetingPlanner }))
);
const TeamDashboard = lazy(() =>
  import('./pages/TeamDashboard').then((m) => ({ default: m.TeamDashboard }))
);
const TravelIntelligence = lazy(() =>
  import('./pages/TravelIntelligence').then((m) => ({
    default: m.TravelIntelligence,
  }))
);
const DeveloperTools = lazy(() =>
  import('./pages/DeveloperTools').then((m) => ({ default: m.DeveloperTools }))
);
const CityInfo = lazy(() =>
  import('./pages/CityInfo').then((m) => ({ default: m.CityInfo }))
);
const GlobalCalendar = lazy(() =>
  import('./pages/GlobalCalendar').then((m) => ({ default: m.GlobalCalendar }))
);
const TimeTools = lazy(() =>
  import('./pages/TimeTools').then((m) => ({ default: m.TimeTools }))
);
const GlobalMarkets = lazy(() =>
  import('./pages/GlobalMarkets').then((m) => ({ default: m.GlobalMarkets }))
);
const Settings = lazy(() =>
  import('./pages/Settings').then((m) => ({ default: m.Settings }))
);

const INTRO_SESSION_KEY = 'worldclock_intro_seen_v1';

const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [introSeen, setIntroSeen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleContinueFromIntro = () => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setIntroSeen(true);
    if (location.pathname === '/intro') {
      navigate('/', { replace: true });
    }
  };

  if (!introSeen || location.pathname === '/intro') {
    return <IntroSlideshow onContinue={handleContinueFromIntro} />;
  }

  return (
    <Layout>
      <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/globe" element={<GlobeSpace />} />
            <Route path="/map" element={<WorldMap />} />
            <Route path="/weather" element={<Weather />} />
            <Route path="/seasons" element={<Astronomy initialTab="seasons" />} />
            <Route
              path="/moon-phases"
              element={<Astronomy initialTab="moon" />}
            />
            <Route
              path="/eclipses"
              element={<Astronomy initialTab="eclipses" />}
            />
            <Route path="/cities" element={<CityExplorer />} />
            <Route path="/day-night" element={<DayNight />} />
            <Route path="/converter" element={<Converter />} />
            <Route path="/compare" element={<TimeComparison />} />
            <Route path="/planner" element={<MeetingPlanner />} />
            <Route path="/team" element={<TeamDashboard />} />
            <Route path="/travel" element={<TravelIntelligence />} />
            <Route path="/developer-tools" element={<DeveloperTools />} />
            <Route path="/city-info" element={<CityInfo />} />
            <Route path="/calendar" element={<GlobalCalendar />} />
            <Route path="/tools" element={<TimeTools />} />
            <Route path="/markets" element={<GlobalMarkets />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </SettingsProvider>
    </ErrorBoundary>
  );
};

export default App;