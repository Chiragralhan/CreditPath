import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { Toast } from '../components/ui/Toast.jsx';
import { fetchDashboard, resetDemoProfile } from '../services/api.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(null);

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(nextToast);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(null);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
  }, []);

  const loadDashboard = useCallback(async (signal) => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const data = await fetchDashboard(signal);
      setDashboard(data);
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setDashboardError(error.message || 'Unable to load dashboard data.');
    } finally {
      if (!signal?.aborted) {
        setDashboardLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard, refreshTick]);

  const refreshAll = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const openDemoReset = useCallback(() => {
    setResetError(null);
    setResetOpen(true);
  }, []);

  const closeDemoReset = useCallback(() => {
    if (!resetting) {
      setResetOpen(false);
      setResetError(null);
    }
  }, [resetting]);

  const confirmDemoReset = useCallback(async () => {
    setResetting(true);
    setResetError(null);
    try {
      await resetDemoProfile();
      setResetOpen(false);
      setRefreshTick((tick) => tick + 1);
      navigate('/');
      showToast({
        type: 'success',
        title: 'Demo profile restored',
        message: "Rahul's original synthetic financial baseline has been restored.",
      });
    } catch (error) {
      setResetError(error.message || 'Could not reset the demonstration profile.');
    } finally {
      setResetting(false);
    }
  }, [navigate, showToast]);

  const value = useMemo(
    () => ({
      dashboard,
      dashboardLoading,
      dashboardError,
      refreshTick,
      refreshAll,
      reloadDashboard: () => loadDashboard(),
      showToast,
      openDemoReset,
    }),
    [dashboard, dashboardLoading, dashboardError, refreshTick, refreshAll, loadDashboard, showToast, openDemoReset]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={resetOpen}
        onClose={closeDemoReset}
        onConfirm={confirmDemoReset}
        title="Reset demonstration profile?"
        description="This restores Rahul's original synthetic financial data and clears recorded demonstration repayments and changes."
        note="This resets local demo cards, plans, repayments, scores, and goals back to the baseline dataset."
        confirmLabel="Reset demo profile"
        cancelLabel="Cancel"
        confirmVariant="dangerSolid"
        loading={resetting}
        error={resetError}
      />
      <Toast toast={toast} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppProvider.');
  }
  return ctx;
}
