import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import DashboardScreen from './src/screens/DashboardScreen';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkToken = async () => {
      const token = await AsyncStorage.getItem('access_token');
      setIsAuthenticated(!!token);
      setChecking(false);
    };
    checkToken();
  }, []);

  if (checking) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#0f172a',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size='large' color='#38bdf8' />
      </View>
    );
  }

  if (isAuthenticated) {
    return (
      <DashboardScreen 
        onLogout={() => {
          setIsAuthenticated(false);
          setAuthMode('login');
        }}
      />
      );
  }

  if (authMode === 'register') {
    return (
      <RegisterScreen
        onRegisterSuccess={() => setIsAuthenticated(true)}
        onNavigateLogin={() => setAuthMode('login')}
      />
    );
  }

  return (
    <LoginScreen
      onLoginSuccess={() => setIsAuthenticated(true)}
      onNavigateRegister={() => setAuthMode('register')}
    />
  );
}