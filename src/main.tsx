import React from 'react'
import ReactDOM from 'react-dom/client'
import Pomodoro from "./pages/pomodoro";
import Home from "./pages/home";
import "./App.css"
import { createHashRouter, RouterProvider } from "react-router-dom";

const router = createHashRouter([
  {
    path: "/",
    element: <Home />,
  },
  { path: '/pomodoro', element: <Pomodoro /> }
]);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)

// Use contextBridge
window.ipcRenderer.on('main-process-message', (_event, message) => {
  console.log(message)
})
