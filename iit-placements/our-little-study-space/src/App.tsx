import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/toast'
import { StudentDashboardPage } from '@/pages/StudentDashboardPage'
import { PartnerSharedPage } from '@/pages/PartnerSharedPage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<StudentDashboardPage />} />
          <Route path="/shared" element={<PartnerSharedPage />} />
          <Route path="/her" element={<Navigate to="/shared" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  )
}
