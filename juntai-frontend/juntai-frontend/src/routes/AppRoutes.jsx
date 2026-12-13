import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

// Páginas
import Login from '../pages/Login';
import Feed from '../pages/Feed';
import Groups from '../pages/Groups';
import Calendar from '../pages/Calendar';
import Messages from '../pages/Messages';

export default function AppRoutes() {
    const { isAuthenticated } = useAuth();

    return (
        <Routes>
            <Route path="/login" element={<Login />} />
            
            {/* Rotas Protegidas */}
            <Route path="/feed" element={isAuthenticated ? <Feed /> : <Navigate to="/login" />} />
            <Route path="/groups" element={isAuthenticated ? <Groups /> : <Navigate to="/login" />} />
            <Route path="/messages" element={isAuthenticated ? <Messages /> : <Navigate to="/login" />} />
            <Route path="/calendar" element={isAuthenticated ? <Calendar /> : <Navigate to="/login" />} />

            <Route path="*" element={<Navigate to="/feed" />} />
        </Routes>
    );
}