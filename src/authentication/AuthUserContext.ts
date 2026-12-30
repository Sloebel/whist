import React from 'react';
import type firebase from 'firebase/compat/app';

export type UserContext = firebase.User | null;

const AuthUserContext = React.createContext<UserContext>(null);

export default AuthUserContext;
