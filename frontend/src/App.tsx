import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import ProtectedRoute from './components/ProtectedRoute'
import RequireMembership from './components/RequireMembership'
import { AuthProvider } from './context/AuthContext'
import { WorkspaceProvider } from './context/WorkspaceContext'
import AcceptInvite from './pages/AcceptInvite'
import CheckEmail from './pages/CheckEmail'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Signup from './pages/Signup'
import Clients from './pages/compliance/Clients'
import ComplianceJobs from './pages/compliance/Jobs'
import Notices from './pages/compliance/Notices'
import Godowns from './pages/masters/Godowns'
import LedgerGroups from './pages/masters/LedgerGroups'
import Ledgers from './pages/masters/Ledgers'
import StockItems from './pages/masters/StockItems'
import BalanceSheet from './pages/reports/BalanceSheet'
import ProfitLoss from './pages/reports/ProfitLoss'
import TrialBalance from './pages/reports/TrialBalance'
import AllVouchers from './pages/vouchers/AllVouchers'
import NewContra from './pages/vouchers/NewContra'
import NewJournal from './pages/vouchers/NewJournal'
import NewPayment from './pages/vouchers/NewPayment'
import NewPurchase from './pages/vouchers/NewPurchase'
import NewReceipt from './pages/vouchers/NewReceipt'
import NewSale from './pages/vouchers/NewSale'
import Settings from './pages/workspace/Settings'
import Team from './pages/workspace/Team'

function App() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/login" element={<Login />} />
            <Route path="/check-email" element={<CheckEmail />} />
            <Route path="/accept-invite" element={<AcceptInvite />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute>
                  <Onboarding />
                </ProtectedRoute>
              }
            />

            {/* In-app routes — all wrapped by AppShell (sidebar + top bar) */}
            <Route
              element={
                <ProtectedRoute>
                  <RequireMembership>
                    <AppShell />
                  </RequireMembership>
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />

              <Route path="/masters/ledgers" element={<Ledgers />} />
              <Route path="/masters/ledger-groups" element={<LedgerGroups />} />
              <Route path="/masters/stock-items" element={<StockItems />} />
              <Route path="/masters/godowns" element={<Godowns />} />

              <Route path="/vouchers" element={<AllVouchers />} />
              <Route path="/vouchers/new-sale" element={<NewSale />} />
              <Route path="/vouchers/new-purchase" element={<NewPurchase />} />
              <Route path="/vouchers/new-payment" element={<NewPayment />} />
              <Route path="/vouchers/new-receipt" element={<NewReceipt />} />
              <Route path="/vouchers/new-journal" element={<NewJournal />} />
              <Route path="/vouchers/new-contra" element={<NewContra />} />

              <Route path="/reports/trial-balance" element={<TrialBalance />} />
              <Route path="/reports/balance-sheet" element={<BalanceSheet />} />
              <Route path="/reports/profit-loss" element={<ProfitLoss />} />

              <Route path="/compliance/jobs" element={<ComplianceJobs />} />
              <Route path="/compliance/notices" element={<Notices />} />
              <Route path="/compliance/clients" element={<Clients />} />

              <Route path="/workspace/team" element={<Team />} />
              <Route path="/workspace/settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </WorkspaceProvider>
    </AuthProvider>
  )
}

export default App
