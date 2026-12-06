import { MongoClient } from 'mongodb';

const buildings = [
  {
    name: 'Adams Building',
    address: '3450 Rue University',
    latitude: 45.505282,
    longitude: -73.575517,
    image: '/images/buildings/adams.png',
  },
  {
    name: 'Arts Building',
    address: '853 Sherbrooke Street West',
    latitude: 45.505384,
    longitude: -73.577835,
    image: '/images/buildings/arts.png',
  },
  {
    name: 'Birks Building',
    address: '3520 Rue University',
    latitude: 45.506832,
    longitude: -73.577282,
    image: '/images/buildings/birks.png',
  },
  {
    name: 'Bronfman Building',
    address: '1001 Sherbrooke Street West',
    latitude: 45.502545,
    longitude: -73.576608,
    image: '/images/buildings/bronfman.png',
  },
  {
    name: 'Burnside Hall',
    address: '805 Sherbrooke Street West',
    latitude: 45.504634,
    longitude: -73.574914,
    image: '/images/buildings/burnside.png',
  },
  {
    name: 'Chancellor Day Hall',
    address: '3644 Peel Street',
    latitude: 45.503023,
    longitude: -73.580817,
    image: '/images/buildings/chancellor-day.png',
  },
  {
    name: 'Dawson Hall',
    address: '853 Sherbrooke Street West',
    latitude: 45.505384,
    longitude: -73.577835,
    image: '/images/buildings/dawson.png',
  },
  {
    name: 'Education Building',
    address: '3700 McTavish Street',
    latitude: 45.504717,
    longitude: -73.580241,
    image: '/images/buildings/education.png',
  },
  {
    name: 'McConnell Engineering Building',
    address: '3480 Rue University',
    latitude: 45.506098,
    longitude: -73.576427,
    image: '/images/buildings/mcconnell.png',
  },
  {
    name: 'Macdonald Engineering Building',
    address: '817 Sherbrooke Street West',
    latitude: 45.505789,
    longitude: -73.576447,
    image: '/images/buildings/macdonald-engineering.png',
  },
  {
    name: 'Trottier Building',
    address: '3630 Rue University',
    latitude: 45.507389,
    longitude: -73.578826,
    image: '/images/buildings/trottier.png',
  },
  {
    name: 'Leacock Building',
    address: '855 Sherbrooke Street West',
    latitude: 45.504326,
    longitude: -73.577861,
    image: '/images/buildings/leacock.png',
  },
  {
    name: 'Maass Chemistry Building',
    address: '801 Sherbrooke Street West',
    latitude: 45.504764,
    longitude: -73.574201,
    image: '/images/buildings/maass.png',
  },
  {
    name: 'McLennan Library',
    address: '3459 McTavish Street',
    latitude: 45.503106,
    longitude: -73.576191,
    image: '/images/buildings/mclennan.jpg',
  },
  {
    name: 'McIntyre Medical Building',
    address: '1200 Avenue des Pins West',
    latitude: 45.503263,
    longitude: -73.582901,
    image: '/images/buildings/mcintyre.png',
  },
  {
    name: 'Macdonald Harrington Building',
    address: '815 Sherbrooke Street West',
    latitude: 45.505193,
    longitude: -73.575928,
    image: '/images/buildings/macdonald-harrington.png',
  },
  {
    name: 'Redpath Library',
    address: '3461 McTavish Street',
    latitude: 45.503832,
    longitude: -73.577426,
    image: '/images/buildings/redpath-library.png',
  },
  {
    name: 'Redpath Museum',
    address: '859 Sherbrooke Street West',
    latitude: 45.504467,
    longitude: -73.577385,
    image: '/images/buildings/redpath-museum.png',
  },
  {
    name: 'Redpath Hall',
    address: '3461 McTavish Street',
    latitude: 45.503832,
    longitude: -73.577426,
    image: '/images/buildings/redpath-hall.png',
  },
  {
    name: 'Rutherford Physics Building',
    address: '3600 Rue University',
    latitude: 45.507178,
    longitude: -73.578349,
    image: '/images/buildings/rutherford.png',
  },
  {
    name: 'Strathcona Anatomy and Dentistry',
    address: '3640 Rue University',
    latitude: 45.507437,
    longitude: -73.579842,
    image: '/images/buildings/strathcona.png',
  },
  {
    name: 'Stewart Biology Building',
    address: '1205 Avenue du Docteur-Penfield',
    latitude: 45.502559,
    longitude: -73.580875,
    image: '/images/buildings/stewart.png',
  },
];

const client = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', {
  serverSelectionTimeoutMS: 5000,
});

try {
  const db = client.db(process.env.MONGODB_DB ?? 'mcgillaccess');
  const result = await db.collection('locations').bulkWrite(buildings.map(building => ({
    updateOne: {
      filter: { name: building.name },
      update: { $set: building },
      upsert: true,
    },
  })));
  console.log(`Added ${result.upsertedCount} campus locations. ${result.matchedCount} already existed.`);
} catch (error) {
  console.error('Could not seed locations:', error.name);
  process.exitCode = 1;
} finally {
  await client.close();
}
