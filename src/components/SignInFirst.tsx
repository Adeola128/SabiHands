import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { choseToLeave } from '../contexts/AuthContext';
import { peekNext, saveNext } from '../lib/returnTo';

/** Sends someone to sign in, and remembers where they were going */
const SignInFirst: React.FC<{ to?: string }> = ({ to = '/login' }) => {
  const { pathname, search } = useLocation();
  useState(() => {
    if (!choseToLeave() && !peekNext()?.expired) saveNext(pathname + search);
  });
  return <Navigate to={to} replace />;
};

export default SignInFirst;
