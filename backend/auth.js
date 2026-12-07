
//rose
//imports and basic constants! ^-^
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { sendApiError } from './apiError.js';
const deriveKey = promisify(scrypt);
const dummySalt = randomBytes(16).toString('hex');
const hashLength = 64;
//I implemented Gmail SMTP for email verification!
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ''),
  },
});
function validEmail(email) {
  return typeof email === 'string'
    && email.trim().length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

//shared cred validation for reg and login
function validCredentials(body) {
  const { email, password } = body || {};

  if (!validEmail(email) || typeof password !== 'string'
      || password.length < 8 || password.length > 128) {
    return null;
  }

  return {
    email: email.trim().toLowerCase(),
    password,
  };
}



//only give info that the frontend def needs
function publicUser(user) {
  return {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
  };
}

function verificationTokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function sendVerificationEmail(email, token) {
  const url = new URL('/api/auth/verify-email', process.env.PUBLIC_API_URL);
  url.searchParams.set('token', token);

  await transporter.sendMail({
    from: process.env.GMAIL_USER,
    to: email,
    subject: 'Verify your McGillAccess account',
    text: `Click this link to activate your account: ${url}`,
  });
}

export function authRoutes(db, { requireAuth, startSession, endSession }) {
  const router = Router();
  const users = db.collection('users');

  router.post('/register', async (req, res) => {
    const credentials = validCredentials(req.body);
    const name = req.body?.name;

    if (!credentials || typeof name !== 'string'
        || !name.trim() || name.trim().length > 120) {
      return sendApiError(
        res, 400, 'VALIDATION_ERROR',
        'Enter a name, valid email, and password of 8 to 128 characters.'
      );
    }

    const salt = randomBytes(16).toString('hex');
    const passwordHash = (
      await deriveKey(credentials.password, salt, hashLength)
    ).toString('hex');

    const token = randomBytes(32).toString('hex');
    const user = {
      name: name.trim(),
      email: credentials.email,
      salt,
      passwordHash,
      emailVerified: false,
      emailVerificationTokenHash: verificationTokenHash(token),
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
    let insertedId;
    try {
      const result = await users.insertOne(user);
      insertedId = result.insertedId;
    } catch (error) {
      if (error.code === 11000) {
        return sendApiError(
          res, 409, 'EMAIL_IN_USE',
          'An account already uses that email.'
        );
      }
      throw error;
    }


    try {
      await sendVerificationEmail(user.email, token);
    } catch (error) {
      console.error('Could not send verification email:', error.message);

      await users.deleteOne({
        _id: insertedId,
        emailVerified: false,
      });

      return sendApiError(
        res, 503, 'EMAIL_DELIVERY_FAILED',
        'Could not send verification email. Please try again.'
      );
    }

    return res.status(201).json({
      message: 'Registration received. Check your email to activate your account.',
    });
  });

  router.get('/verify-email', async (req, res) => {
    const token = req.query.token;

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      return sendApiError(
        res, 400, 'INVALID_VERIFICATION_TOKEN',
        'The verification link is invalid or expired.'
      );
    }
    const result = await users.updateOne(
      {
        emailVerificationTokenHash: verificationTokenHash(token),
        emailVerificationExpiresAt: { $gt: new Date() },
        emailVerified: false,
      },
      {
        $set: {
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
        $unset: {
          emailVerificationTokenHash: '',
          emailVerificationExpiresAt: '',
        },
      }
    );
    if (result.matchedCount === 0) {
      return sendApiError(
        res, 400, 'INVALID_VERIFICATION_TOKEN',
        'The verification link is invalid or expired.'
      );
    }

    
    return res.json({
      message: 'Email verified. You can now sign in.',
    });
  });



  router.post('/login', async (req, res) => {
    const credentials = validCredentials(req.body);

    if (!credentials) {
      return sendApiError(
        res, 401, 'INVALID_CREDENTIALS',
        'Invalid email or password.'
      );
    }

    const user = await users.findOne({
      email: credentials.email,
    });

    const salt = user?.salt || dummySalt;
    //lets me use scrpyt with async/await instead of callbacks
    const derivedKey = await deriveKey(
      credentials.password, salt, hashLength
    );

    const storedHash = Buffer.from(user?.passwordHash || '', 'hex');
    const validHash = storedHash.length === hashLength;

    const passwordMatches = timingSafeEqual(
      derivedKey,
      validHash ? storedHash : Buffer.alloc(hashLength)
    );

    if (!user || !user.salt || !validHash || !passwordMatches) {
      return sendApiError(
        res, 401, 'INVALID_CREDENTIALS',
        'Invalid email or password.'
      );
    }

    if (!user.emailVerified) {
      return sendApiError(
        res, 403, 'EMAIL_NOT_VERIFIED',
        'Verify your email address before signing in.'
      );
    }

    await startSession(req, res, user._id);



    return res.json({
      user: publicUser(user),
    });
  });
  router.get('/me', requireAuth, async (req, res) => {
    const user = await users.findOne({ _id: req.userId });

    if (!user) {
      await endSession(req, res);
      return sendApiError(res, 401, 'UNAUTHORIZED', 'Please sign in.');
    }

    return res.json({
      user: publicUser(user),
    });
  });


  router.post('/logout', async (req, res) => {
    await endSession(req, res);
    return res.status(204).end();
  });

  return router;
}
