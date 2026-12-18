import firebase from "firebase/compat/app";
import "firebase/compat/firestore";
import "firebase/compat/auth";
import { SEASON_YEAR } from "../constants/league";

const firebaseConfig = {
  apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y",
  authDomain: "pvgc-league.firebaseapp.com",
  projectId: "pvgc-league",
  storageBucket: "pvgc-league.firebasestorage.app",
  messagingSenderId: "731595471102",
  appId: "1:731595471102:web:d4ad8bf15746bab7874daf",
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const db = firebase.firestore();
const auth = firebase.auth();


const LEAGUE_DOC_ID = `league-${SEASON_YEAR}`;
const LEAGUE_DOC = db.collection("pvgc").doc(LEAGUE_DOC_ID);
// Roster and schedule edited in the app. See lib/seasonSetup.js.
const SETUP_DOC = db.collection("pvgc").doc(`${LEAGUE_DOC_ID}-setup`);
const WEEK_SCORES_COL = LEAGUE_DOC.collection("weekScores");

// Another season's scores, read once, for hole stats across seasons.
// → { results: { week: { matchKey: rec } }, cancelledWeeks, handicaps }
async function fetchSeasonScores(year, normalize = (r) => r) {
  const doc = db.collection("pvgc").doc(`league-${year}`);
  const [league, scores] = await Promise.all([doc.get(), doc.collection("weekScores").get()]);
  const results = {};
  scores.forEach((d) => {
    const [w, mk] = d.id.split("_");
    if (!w || !mk) return;
    (results[w] ||= {})[mk] = normalize(d.data());
  });
  const data = league.exists ? league.data() : {};
  return { results, cancelledWeeks: data.cancelledWeeks || [], handicaps: data.handicaps || {} };
}

export { firebase, db, auth, LEAGUE_DOC, LEAGUE_DOC_ID, SETUP_DOC, WEEK_SCORES_COL, fetchSeasonScores };
