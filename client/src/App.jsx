import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { ActionPlanPage } from './pages/ActionPlanPage.jsx';
import { BorrowingGoalsPage } from './pages/BorrowingGoalsPage.jsx';
import { CreditScorePage } from './pages/CreditScorePage.jsx';
import { MyCardsPage } from './pages/MyCardsPage.jsx';
import { MyProgressPage } from './pages/MyProgressPage.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { RepaymentPlannerPage } from './pages/RepaymentPlannerPage.jsx';

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/cards" element={<MyCardsPage />} />
            <Route path="/planner" element={<RepaymentPlannerPage />} />
            <Route path="/action-plan" element={<ActionPlanPage />} />
            <Route path="/goals" element={<BorrowingGoalsPage />} />
            <Route path="/progress" element={<MyProgressPage />} />
            <Route path="/credit-score" element={<CreditScorePage />} />
            <Route path="*" element={<OverviewPage />} />
          </Routes>
        </AppShell>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
