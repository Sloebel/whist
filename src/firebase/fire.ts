// The compat imports keep the older firebase.auth() style that the app is written in.
import firebase from 'firebase/compat/app';
import 'firebase/compat/database';
import 'firebase/compat/auth';
import 'firebase/compat/functions';

// Production builds always use the live project. Everywhere else mock data is the default,
// and the live project has to be asked for: npm run start:real
export const isMockData = process.env.NODE_ENV !== 'production' && process.env.REACT_APP_DATA_MODE !== 'real';

// Initialize Firebase
const config = isMockData
	? {
			apiKey: 'mock',
			projectId: 'demo-whist',
			databaseURL: 'http://127.0.0.1:9000?ns=demo-whist'
	  }
	: {
			apiKey: process.env.REACT_APP_API_KEY,
			authDomain: process.env.REACT_APP_AUTH_DOMAIN,
			databaseURL: process.env.REACT_APP_DATABASE_URL,
			projectId: process.env.REACT_APP_PROJECT_ID,
			storageBucket: process.env.REACT_APP_STORAGE_BUCKET,
			messagingSenderId: process.env.REACT_APP_MESSAGING_SENDER_ID
	  };
const fire = firebase.initializeApp(config);

const auth = firebase.auth();
const db = firebase.database();

if (isMockData) {
	auth.useEmulator('http://127.0.0.1:9099');
	fire.functions().useEmulator('127.0.0.1', 5001);

	if (process.env.NODE_ENV === 'development') {
		// one player per tab, so a full game can be played in one browser
		auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
	}
}

export { fire, db, auth };
