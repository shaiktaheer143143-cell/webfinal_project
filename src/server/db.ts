import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'campus_portal.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      student_id TEXT NOT NULL,
      department TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      password_hash TEXT NOT NULL,
      phone TEXT,
      reset_token_hash TEXT,
      reset_token_expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('lost', 'found')),
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      color TEXT,
      contact_info TEXT,
      location TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      google_maps_url TEXT,
      event_date TEXT NOT NULL,
      event_time TEXT,
      image_url TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'claimed', 'returned', 'archived')),
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending', 'verified', 'rejected')),
      recovery_status TEXT NOT NULL DEFAULT 'open' CHECK(recovery_status IN ('open', 'matched', 'recovered')),
      reporter_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lost_item_id INTEGER NOT NULL,
      found_item_id INTEGER NOT NULL,
      match_score REAL NOT NULL,
      match_reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'suggested' CHECK(status IN ('suggested', 'verified', 'dismissed')),
      verified_by INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(lost_item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY(found_item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      claimant_id INTEGER NOT NULL,
      proof_details TEXT NOT NULL,
      contact_note TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      reviewer_note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY(claimant_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_item_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purpose TEXT NOT NULL CHECK(purpose IN ('email_code', 'backup_token')),
      token_prefix TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      recovery_email TEXT,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
  `);

  ensureColumn('items', 'color', 'TEXT');
  ensureColumn('items', 'contact_info', 'TEXT');
  ensureColumn('items', 'latitude', 'REAL');
  ensureColumn('items', 'longitude', 'REAL');
  ensureColumn('items', 'google_maps_url', 'TEXT');
  ensureColumn('items', 'event_time', 'TEXT');
  ensureColumn('items', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn('items', 'recovery_status', "TEXT NOT NULL DEFAULT 'open'");
  ensureColumn('users', 'reset_token_hash', 'TEXT');
  ensureColumn('users', 'reset_token_expires_at', 'TEXT');
  ensureColumn('users', 'phone', 'TEXT');

  // Ensure default students have phone numbers populated
  db.exec(`
    UPDATE users SET phone = '+91 98765 01014' WHERE email = 'aarav.nair@saiuniversity.edu.in' AND (phone IS NULL OR phone = '');
    UPDATE users SET phone = '+91 98765 02022' WHERE email = 'diya.menon@saiuniversity.edu.in' AND (phone IS NULL OR phone = '');
    UPDATE users SET phone = '+91 98765 03041' WHERE email = 'rohan.kulkarni@saiuniversity.edu.in' AND (phone IS NULL OR phone = '');
    UPDATE users SET phone = '+91 98765 04009' WHERE email = 'meera.iyer@saiuniversity.edu.in' AND (phone IS NULL OR phone = '');
  `);

  // Clear any legacy location or GPS metadata from existing rows
  db.exec(
    `UPDATE items
     SET location = '', latitude = NULL, longitude = NULL, google_maps_url = NULL
     WHERE location != '' OR latitude IS NOT NULL OR longitude IS NOT NULL OR google_maps_url IS NOT NULL`,
  );

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM items').get() as { count: number };
  if (countRow.count > 0) {
    return;
  }

  seedInitialData();
}

function seedInitialData(): void {
  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, student_id, department, role, password_hash, phone, created_at)
    VALUES (?, ?, ?, ?, 'student', ?, ?, ?)
  `);

  const placeholderHash = hashPassword(`seeded-community-${Date.now()}-${Math.random()}`);
  const u1 = Number(
    insertUser.run(
      'Aarav Nair',
      'aarav.nair@saiuniversity.edu.in',
      'SU2026CS014',
      'School of Computing & Data Science',
      placeholderHash,
      '+91 98765 01014',
      now,
    ).lastInsertRowid,
  );
  const u2 = Number(
    insertUser.run(
      'Diya Menon',
      'diya.menon@saiuniversity.edu.in',
      'SU2026DS022',
      'School of Computing & Data Science',
      placeholderHash,
      '+91 98765 02022',
      now,
    ).lastInsertRowid,
  );
  const u3 = Number(
    insertUser.run(
      'Rohan Kulkarni',
      'rohan.kulkarni@saiuniversity.edu.in',
      'SU2026CS041',
      'School of Computing & Data Science',
      placeholderHash,
      '+91 98765 03041',
      now,
    ).lastInsertRowid,
  );
  const u4 = Number(
    insertUser.run(
      'Meera Iyer',
      'meera.iyer@saiuniversity.edu.in',
      'SU2026AS009',
      'School of Arts & Sciences',
      placeholderHash,
      '+91 98765 04009',
      now,
    ).lastInsertRowid,
  );

  const insertItem = db.prepare(`
    INSERT INTO items (
      title, type, category, description, color, contact_info,
      location, latitude, longitude, google_maps_url,
      event_date, event_time, image_url, status, verification_status, recovery_status,
      reporter_id, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, '', NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seededItems: Array<{
    title: string;
    type: 'lost' | 'found';
    category: string;
    description: string;
    color: string;
    contactInfo: string;
    eventDate: string;
    eventTime: string;
    imageUrl: string | null;
    status: 'active' | 'claimed' | 'returned';
    verificationStatus: 'pending' | 'verified';
    recoveryStatus: 'open' | 'matched' | 'recovered';
    reporterId: number;
  }> = [
    {
      title: 'Charcoal Wool Sleeve & Silver MacBook Air',
      type: 'found',
      category: 'Electronics',
      description:
        'Found inside a charcoal felt zipper sleeve with tan leather pull tab after the 2 PM Systems lecture.',
      color: 'Charcoal Silver',
      contactInfo: 'aarav.nair@saiuniversity.edu.in · Ext 1012',
      eventDate: '2026-11-27',
      eventTime: '14:20',
      imageUrl: '/src/assets/images/item_macbook_sleeve_1795888452799.jpg',
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u1,
    },
    {
      title: 'Matte Black Wireless Headphones & Fabric Case',
      type: 'found',
      category: 'Electronics',
      description:
        'Over-ear wireless headphones resting inside a zippered dark gray travel case with braided audio cable.',
      color: 'Matte Black',
      contactInfo: 'diya.menon@saiuniversity.edu.in',
      eventDate: '2026-11-26',
      eventTime: '16:45',
      imageUrl: '/src/assets/images/item_wireless_headphones_1795888452695.jpg',
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u2,
    },
    {
      title: 'Dark Espresso Cardholder & Locker Key 341',
      type: 'found',
      category: 'Keys & Wallets',
      description:
        'Slim stitched espresso leather cardholder paired with a brass keyring stamped GYM 341.',
      color: 'Espresso Brown',
      contactInfo: 'rohan.kulkarni@saiuniversity.edu.in',
      eventDate: '2026-11-26',
      eventTime: '10:15',
      imageUrl: '/src/assets/images/item_leather_wallet_1795888453254.jpg',
      status: 'claimed',
      verificationStatus: 'verified',
      recoveryStatus: 'matched',
      reporterId: u3,
    },
    {
      title: 'Slate-Blue Hydros Steel Bottle & Linen Notebook',
      type: 'lost',
      category: 'Bottles & Gear',
      description:
        'Matte slate-blue insulated water bottle and a beige hardcover linen notebook with a navy elastic band.',
      color: 'Slate Blue',
      contactInfo: 'meera.iyer@saiuniversity.edu.in',
      eventDate: '2026-11-25',
      eventTime: '13:10',
      imageUrl: '/src/assets/images/item_steel_bottle_1795888454416.jpg',
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u4,
    },
    {
      title: 'Casio Prizm Graphing Calculator & Silver Pen',
      type: 'found',
      category: 'Books & Stationery',
      description:
        'Black Casio scientific graphing calculator with a knurled silver mechanical pencil left after Discrete Mathematics.',
      color: 'Graphite Black',
      contactInfo: 'aarav.nair@saiuniversity.edu.in',
      eventDate: '2026-11-25',
      eventTime: '15:50',
      imageUrl: '/src/assets/images/item_graphing_calculator_1795888453658.jpg',
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u1,
    },
    {
      title: 'Sai University Student ID Card (B.Tech CS)',
      type: 'found',
      category: 'ID Cards & Documents',
      description:
        'University smart ID card in a navy lanyard holder turned in after morning check-in.',
      color: 'Navy Blue',
      contactInfo: 'diya.menon@saiuniversity.edu.in · Ext 1004',
      eventDate: '2026-11-24',
      eventTime: '08:55',
      imageUrl: null,
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u2,
    },
    {
      title: 'SanDisk 1TB Extreme Portable SSD',
      type: 'lost',
      category: 'Electronics',
      description:
        'Black and orange rugged USB-C portable SSD containing project datasets, misplaced after afternoon lab session.',
      color: 'Black Orange',
      contactInfo: 'rohan.kulkarni@saiuniversity.edu.in',
      eventDate: '2026-11-24',
      eventTime: '17:20',
      imageUrl: null,
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u3,
    },
    {
      title: 'Tortoiseshell Reading Glasses in Hard Case',
      type: 'found',
      category: 'Accessories & Apparel',
      description:
        'Warm tortoiseshell prescription eyeglasses inside a matte olive magnetic case.',
      color: 'Tortoiseshell Olive',
      contactInfo: 'meera.iyer@saiuniversity.edu.in',
      eventDate: '2026-11-23',
      eventTime: '12:00',
      imageUrl: null,
      status: 'returned',
      verificationStatus: 'verified',
      recoveryStatus: 'recovered',
      reporterId: u4,
    },
    {
      title: 'Spiral Algorithms & Data Structures Lab Binder',
      type: 'lost',
      category: 'Books & Stationery',
      description:
        'Thick gray spiral-bound lab record with handwritten graph traversal notes and sticky tabs inside.',
      color: 'Gray',
      contactInfo: 'aarav.nair@saiuniversity.edu.in',
      eventDate: '2026-11-22',
      eventTime: '11:05',
      imageUrl: null,
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u1,
    },
    {
      title: 'Navy Rain Jacket (Size M) with Locker Key',
      type: 'found',
      category: 'Accessories & Apparel',
      description:
        'Lightweight waterproof navy windbreaker with a single silver key inside the left zipper pocket.',
      color: 'Navy Blue',
      contactInfo: 'diya.menon@saiuniversity.edu.in',
      eventDate: '2026-11-21',
      eventTime: '13:40',
      imageUrl: null,
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u2,
    },
    {
      title: 'Passport Copy & Academic Transcript Folder',
      type: 'lost',
      category: 'ID Cards & Documents',
      description:
        'Clear snap-button document folder containing attested transcript printouts and scholarship forms.',
      color: 'Clear',
      contactInfo: 'meera.iyer@saiuniversity.edu.in',
      eventDate: '2026-11-20',
      eventTime: '15:00',
      imageUrl: null,
      status: 'active',
      verificationStatus: 'verified',
      recoveryStatus: 'open',
      reporterId: u4,
    },
    {
      title: 'Keychain with Blue Silicone Tag 211',
      type: 'found',
      category: 'Keys & Wallets',
      description:
        'Set of two brass keys attached to a cobalt silicone tag marked 211.',
      color: 'Cobalt Blue',
      contactInfo: 'rohan.kulkarni@saiuniversity.edu.in',
      eventDate: '2026-11-19',
      eventTime: '18:10',
      imageUrl: null,
      status: 'returned',
      verificationStatus: 'verified',
      recoveryStatus: 'recovered',
      reporterId: u3,
    },
  ];

  const insertedIds: number[] = [];
  for (const item of seededItems) {
    const res = insertItem.run(
      item.title,
      item.type,
      item.category,
      item.description,
      item.color,
      item.contactInfo,
      item.eventDate,
      item.eventTime,
      item.imageUrl,
      item.status,
      item.verificationStatus,
      item.recoveryStatus,
      item.reporterId,
      now,
    );
    insertedIds.push(Number(res.lastInsertRowid));
  }

  const insertClaim = db.prepare(`
    INSERT INTO claims (item_id, claimant_id, proof_details, contact_note, status, reviewer_note, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertClaim.run(
    insertedIds[2],
    u4,
    'Locker 341 is registered to my gym pass; cardholder has two transit cards and initials M.I. inside.',
    'Available between 1 PM and 3 PM · meera.iyer@saiuniversity.edu.in',
    'approved',
    'Verified locker registration and cardholder contents.',
    now,
    now,
  );

  insertClaim.run(
    insertedIds[1],
    u3,
    'Left earcup has a faint hairline mark and USB-C adapter cable is tucked inside the mesh pocket.',
    'Available after 4:30 PM · rohan.kulkarni@saiuniversity.edu.in',
    'pending',
    null,
    now,
    now,
  );

  insertClaim.run(
    insertedIds[4],
    u2,
    'Battery compartment lid has my initials D.M. written on masking tape inside.',
    'Available after 2nd afternoon session · diya.menon@saiuniversity.edu.in',
    'pending',
    null,
    now,
    now,
  );
}
