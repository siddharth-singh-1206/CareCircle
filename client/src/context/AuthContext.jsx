import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('carecircle_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      localStorage.removeItem('carecircle_user');
      return null;
    }
  });
  const [family, setFamily] = useState(null);
  const [members, setMembers] = useState([]);
  const [selectedMember, setSelectedMember] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch logged in user and family members
  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem('carecircle_token');
      if (!token) {
        setLoading(false);
        return;
      }
      if (token === 'demo-token-active-2026') {
        const saved = localStorage.getItem('carecircle_user');
        if (saved) {
          try {
            setUser(JSON.parse(saved));
          } catch (e) {}
        }
        setLoading(false);
        return;
      }
      const res = await api.get('/auth/me');
      if (res.data.success) {
        setUser(res.data.user);
        setFamily(res.data.family);
        if (res.data.family && res.data.family.members) {
          setMembers(res.data.family.members);
          setSelectedMember((prev) => {
            if (prev && res.data.family.members.some((m) => m._id === prev._id)) {
              return res.data.family.members.find((m) => m._id === prev._id);
            }
            return res.data.family.members[0] || null;
          });
        }
      }
    } catch (err) {
      console.warn('Failed to load user profile from server:', err);
      if (err.response && err.response.status === 401) {
        logout();
      } else {
        const saved = localStorage.getItem('carecircle_user');
        if (saved) {
          try {
            setUser(JSON.parse(saved));
          } catch (e) {}
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserProfile();
  }, []);

  const login = async (email, password, role = 'family_owner') => {
    try {
      const res = await api.post('/auth/login', { email, password, role });
      if (res.data.success) {
        localStorage.setItem('carecircle_token', res.data.token);
        localStorage.setItem('carecircle_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        if (res.data.user.role !== 'doctor') {
          await fetchUserProfile();
        }
        return { success: true, user: res.data.user };
      }
      return { success: false, message: res.data.message };
    } catch (err) {
      // The server answered (wrong password, rate limit, validation...): never bypass it.
      if (err.response) {
        return {
          success: false,
          message: err.response.data?.message || 'Login failed',
        };
      }
      console.warn('Backend login unreachable, falling back to offline demo mode:', err);
      // Offline / Demo viva fallback
      let demoUser;
      if (role === 'doctor' || email.toLowerCase().includes('mehta') || email.toLowerCase().includes('doctor')) {
        demoUser = {
          id: 'demo-doc-mehta',
          name: 'Dr. Arvind Mehta',
          email: email || 'dr.mehta@apollo.com',
          role: 'doctor',
          specialization: 'Senior Consultant Cardiologist',
          hospital: 'Apollo Heart & Vascular Institute',
          registrationNumber: 'MCI-CARD-99214',
        };
      } else {
        demoUser = {
          id: 'demo-fam-siddharth',
          name: 'Siddharth Sharma',
          email: email || 'siddharth@carecircle.com',
          role: 'family_owner',
          phone: '+91 98765 43210',
        };
      }
      localStorage.setItem('carecircle_token', 'demo-token-active-2026');
      localStorage.setItem('carecircle_user', JSON.stringify(demoUser));
      setUser(demoUser);
      return { success: true, user: demoUser };
    }
  };

  const register = async (formData) => {
    try {
      const res = await api.post('/auth/register', formData);
      if (res.data.success) {
        localStorage.setItem('carecircle_token', res.data.token);
        localStorage.setItem('carecircle_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        await fetchUserProfile();
        return { success: true };
      }
      return { success: false, message: res.data.message };
    } catch (err) {
      console.error('Registration error:', err);
      return {
        success: false,
        message:
          err.response?.data?.message ||
          'Cannot connect to backend server. Please make sure the server is running on port 5000',
      };
    }
  };

  const logout = () => {
    localStorage.removeItem('carecircle_token');
    localStorage.removeItem('carecircle_user');
    setUser(null);
    setFamily(null);
    setMembers([]);
    setSelectedMember(null);
  };

  const refreshMembers = async () => {
    try {
      const res = await api.get('/members');
      if (res.data.success) {
        setMembers(res.data.members);
        if (!selectedMember && res.data.members.length > 0) {
          setSelectedMember(res.data.members[0]);
        }
      }
    } catch (err) {
      console.error('Error refreshing members:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        family,
        members,
        selectedMember,
        setSelectedMember,
        loading,
        login,
        register,
        logout,
        refreshMembers,
        fetchUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
