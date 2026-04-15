import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom"
import { Layout } from "./components/Layout"
import { EndpointDashboard } from "./pages/EndpointDashboard"
import { EndpointFrameworkPage } from "./pages/EndpointFrameworkPage"
import { EndpointTester } from "./pages/EndpointTester"
import { EvaluationRunner } from "./pages/EvaluationRunner"
import { ModelBrowser } from "./pages/ModelBrowser"
import { ProfileEditor } from "./pages/ProfileEditor"
import { ProfileGeneralPage } from "./pages/ProfileGeneralPage"
import { ProfileList } from "./pages/ProfileList"
import { ProfileModelsPublishPage } from "./pages/ProfileModelsPublishPage"

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <ProfileList /> },
      { path: "models", element: <ModelBrowser /> },
      { path: "profiles/:id/edit", element: <ProfileEditor /> },
      { path: "profiles/:id/general", element: <ProfileGeneralPage /> },
      { path: "profiles/:id/endpoints", element: <EndpointDashboard /> },
      { path: "profiles/:id/endpoints/:endpointKey", element: <EndpointFrameworkPage /> },
      { path: "profiles/:id/models", element: <ProfileModelsPublishPage /> },
      { path: "profiles/:id/test", element: <EndpointTester /> },
      { path: "profiles/:id/eval", element: <EvaluationRunner /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
])

const App = () => <RouterProvider router={router} />

export default App
