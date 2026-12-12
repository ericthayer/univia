import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { consumeReturnTo } from '../../utils/returnTo';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { supabase } from '../../services/supabaseClient';

export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        // Give the listener in AuthContext a moment to potentially pick it up first, 
        // or just try to get it here. 
        const { data: { session }, error } = await supabase.auth.getSession();

        if (error) {
          console.error('AuthCallback: Error getting session:', error.message);
          const params = new URLSearchParams(window.location.search);
          const errorDescription = params.get('error_description');
          navigate('/signin?error=' + encodeURIComponent(errorDescription || error.message || 'Authentication failed.'));
          return;
        }

        if (session) {
          navigate(consumeReturnTo());
        } else {
          // If no session yet but we have a hash, wait a tiny bit and retry once
          if (window.location.hash.includes('access_token')) {
            await new Promise(resolve => setTimeout(resolve, 500));
            const { data: { session: retrySession } } = await supabase.auth.getSession();
            if (retrySession) {
              navigate(consumeReturnTo());
              return;
            }
          }

          console.error('AuthCallback: No session established after callback');
          navigate('/signin?error=' + encodeURIComponent('Could not establish session. Please try signing in again.'));
        }
      } catch (err) {
        console.error('AuthCallback: Unexpected error:', err);
        navigate('/signin?error=' + encodeURIComponent('An unexpected error occurred.'));
      }
    };

    handleAuthCallback();
  }, [navigate]);

  // No BezelCard here: the callback test renders without the project theme.
  return (
    <Box
      component="main"
      role="status"
      aria-live="polite"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100dvh',
        gap: 2.5,
        bgcolor: 'background.default',
      }}
    >
      <CircularProgress size={40} thickness={3} color="inherit" sx={{ color: 'text.secondary' }} aria-hidden="true" />
      <Typography variant="body1" color="text.secondary">
        Completing sign in...
      </Typography>
    </Box>
  );
}
