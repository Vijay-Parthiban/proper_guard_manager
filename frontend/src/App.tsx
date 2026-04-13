import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { Layout } from "./components/Layout"
import { EndpointDashboard } from "./pages/EndpointDashboard"
import { EndpointTester } from "./pages/EndpointTester"
import { EvaluationRunner } from "./pages/EvaluationRunner"
import { ModelBrowser } from "./pages/ModelBrowser"
import { ProfileEditor } from "./pages/ProfileEditor"
import { ProfileList } from "./pages/ProfileList"

const App = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<ProfileList />} />
          <Route path="/models" element={<ModelBrowser />} />
          <Route path="/profiles/:id/edit" element={<ProfileEditor />} />
          <Route path="/profiles/:id/endpoints" element={<EndpointDashboard />} />
          <Route path="/profiles/:id/test" element={<EndpointTester />} />
          <Route path="/profiles/:id/eval" element={<EvaluationRunner />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
