import { Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { ArenaProvider } from './lib/arenaContext'
import { JobProvider } from './lib/jobContext'
import { ArenaPage } from './pages/ArenaPage'
import { ContestEditPage } from './pages/ContestEditPage'
import { LobbyPage } from './pages/LobbyPage'
import { ReportPage } from './pages/ReportPage'
import { WorksEditPage } from './pages/WorksEditPage'
import { WorkshopPage } from './pages/WorkshopPage'

export default function App() {
  return (
    <ArenaProvider>
      <JobProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<LobbyPage />} />
            <Route path="/arenas/:id/contest" element={<ContestEditPage />} />
            <Route path="/arenas/:id/works" element={<WorksEditPage />} />
            <Route path="/arena" element={<ArenaPage />} />
            <Route path="/workshop" element={<WorkshopPage />} />
            <Route path="/report" element={<ReportPage />} />
          </Route>
        </Routes>
      </JobProvider>
    </ArenaProvider>
  )
}
