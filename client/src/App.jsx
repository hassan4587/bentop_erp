import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Login from "./pages/Login";
import RawMaterialsList from "./pages/RawMaterialsList";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <div className="p-8">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* <Route
        path="/raw-materials"
        element={
          <ProtectedRoute>
            <div className="p-8">Raw Materials page coming next</div>
          </ProtectedRoute>
        }
      /> */}
      <Route path="*" element={<Navigate to="/raw-materials" replace />} />
      <Route
        path="/raw-materials"
        element={
          <ProtectedRoute>
            <RawMaterialsList />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
