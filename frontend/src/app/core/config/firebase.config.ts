import { FirebaseOptions } from 'firebase/app';

// Public browser SDK config for mcrespoportfolio (not a secret; access is enforced by firestore.rules).
// Set to null if Firestore is disabled to fall back cleanly to /api-static/tickets.json.
export const FIREBASE_CONFIG: FirebaseOptions | null = {
  apiKey: 'AIzaSyDWOEo_C52oWlvDrduAekcAMSe6uZKSebg',
  authDomain: 'mcrespoportfolio.firebaseapp.com',
  projectId: 'mcrespoportfolio',
  storageBucket: 'mcrespoportfolio.firebasestorage.app',
  messagingSenderId: '448897942217',
  appId: '1:448897942217:web:68112a5921f709858dc318',
};

export const PRIMARY_OWNER_EMAIL = 'michaelcrespo16@gmail.com';
