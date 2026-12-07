//rose
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { sendApiError } from './apiError.js';
const deriveKey = promisify(scrypt);
const dummySalt = randomBytes(16).toString('hex');
const emailLocalPattern = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const emailDomainLabelPattern = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const emailTldPattern = /^(?:[A-Za-z]{2,}|xn--[A-Za-z0-9-]+)$/i;
const hashLength = 64;

function validEmail(value) {if (typeof value !== 'string') {
    return false;
  }


  const email = value.trim();
  if (email.length > 254) {
    return false;
  }

  const separator = email.lastIndexOf('@');
  if (separator < 1 || separator > 64 || email.indexOf('@') !== separator) {
    return false;
  }

  const local = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  const labels = domain.split('.');
  return (
    emailLocalPattern.test(local) &&
    domain.length <= 253 &&
    labels.length >= 2 &&
    labels.every(
      label => label.length > 0 && label.length <= 63 && emailDomainLabelPattern.test(label)
    ) &&
    emailTldPattern.test(labels[labels.length - 1])
  );
}


function publicUser(user) {
  return {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
  };
}



function validCredentials(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }

  const { email, password } = body;
  if (
    !validEmail(email) ||
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128
  ) {
    return null;
  }

  return { email: email.trim().toLowerCase(), password };
}



function verificationTokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}
function verificationLink(req, token) {
  const configuredBaseUrl = process.env.PUBLIC_API_URL;
  if (!configuredBaseUrl) {
    throw new Error('PUBLIC_API_URL is required to send account verification emails.');
  }

  const url = new URL(configuredBaseUrl);
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) ||
    url.username ||
    url.password
  ) {
    throw new Error('PUBLIC_API_URL must be a public HTTPS URL (or localhost for development).');
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}${req.baseUrl}/verify-email`;
  url.search = '';
  url.hash = '';
  url.searchParams.set('token', token);
  return url.toString();
}
async function sendGmailVerificationEmail({ email, url }) {
  const gmailUser = process.env.GMAIL_USER;
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!gmailUser || !gmailAppPassword) {
    throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD are required to send account verification emails.');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailAppPassword,
    },
  });

  await transporter.sendMail({
    from: { name: 'McGillAccess', address: gmailUser },
    to: email,
    subject: 'Verify your email address',
    text: `Activate your account by opening this link: ${url}`,
    html: `<p>Activate your account by clicking the link below:</p><p><a href="${url}">Verify email address</a></p>`,
  });
}
function validPasswordHash(value) {
  return typeof value === 'string' && /^[a-f\d]{128}$/i.test(value);
}


function validSalt(value) {
  return typeof value === 'string' && /^[a-f\d]{32}$/i.test(value);
}

export function authRoutes(db, { requireAuth, startSession, endSession }) {
  if (!db || typeof db.collection !== 'function') {
    throw new Error('authRoutes requires the shared MongoDB database.');
  }
  if (
    typeof requireAuth !== 'function' ||
    typeof startSession !== 'function' ||
    typeof endSession !== 'function'
  ) {
    throw new Error('authRoutes requires the sessionAuth handlers.');
  }

  const router = Router();
  const users = db.collection('users');

  router.post('/register', async (req, res) => {
    const credentials = validCredentials(req.body);
    const name = req.body?.name;
    if (
      !credentials ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 120
    ) {
      return sendApiError(
        res,
        400,
        'VALIDATION_ERROR',
        'Enter a name, valid email, and password of 8 to 128 characters.'
      );
    }

    const salt = randomBytes(16).toString('hex');
    const passwordHash = (
      await deriveKey(credentials.password, salt, hashLength)
    ).toString('hex');
    const user = {
      name: name.trim(),
      email: credentials.email,
      salt,
      passwordHash,
      emailVerified: false,
    };

    const token = randomBytes(32).toString('hex');
    user.emailVerificationTokenHash = verificationTokenHash(token);
    user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    try {
      const { insertedId } = await users.insertOne(user);
      user._id = insertedId;
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
      return sendApiError(res, 409, 'EMAIL_IN_USE', 'An account already uses that email.');
    }

    try {
      await sendGmailVerificationEmail({
        email: user.email,
        url: verificationLink(req, token),
      });
    } catch (error) {
      console.error('Verification email delivery failed:', error.message);
      await users.deleteOne({ _id: user._id });
      return sendApiError(
        res,
        503,
        'EMAIL_DELIVERY_FAILED',
        'We could not send the verification email. Please try registering again.'
      );
    }
    

    return res.status(201).json({
      message: 'Registration received. Check your email to activate your account.',
    });
  });

  router.get('/verify-email', async (req, res) => {
    const { token } = req.query;
    if (typeof token !== 'string' || !/^[a-f\d]{64}$/i.test(token)) {
      return sendApiError(
        res,
        400,
        'INVALID_VERIFICATION_TOKEN',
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
        $set: { emailVerified: true, emailVerifiedAt: new Date() },
        $unset: { emailVerificationTokenHash: '', emailVerificationExpiresAt: '' },
      }
    );
    if (result.matchedCount === 0) {
      return sendApiError(
        res,
        400,
        'INVALID_VERIFICATION_TOKEN',
        'The verification link is invalid or expired.'
      );
    }

    return res.json({ message: 'Email verified. You can now sign in.' });
  });

  router.post('/login', async (req, res) => {
    const credentials = validCredentials(req.body);
    if (!credentials) {
      return sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const user = await users.findOne({ email: credentials.email });
    const hasValidSalt = validSalt(user?.salt);
    const salt = hasValidSalt ? user.salt : dummySalt;
    const derivedKey = await deriveKey(credentials.password, salt, hashLength);
    const expectedHash = validPasswordHash(user?.passwordHash)
      ? Buffer.from(user.passwordHash, 'hex')
      : Buffer.alloc(hashLength);
    const passwordMatches = timingSafeEqual(derivedKey, expectedHash);

    if (
      !user ||
      !hasValidSalt ||
      !validPasswordHash(user.passwordHash) ||
      !passwordMatches
    ) {
      return sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    if (user.emailVerified !== true) {
      return sendApiError(
        res,
        403,
        'EMAIL_NOT_VERIFIED',
        'Verify your email address before signing in.'
      );
    }

    await startSession(req, res, user._id);
    return res.json({ user: publicUser(user) });
  });

  router.get('/me', requireAuth, async (req, res) => {
    const user = await users.findOne({ _id: req.userId });
    if (!user) {
      await endSession(req, res);
      return sendApiError(res, 401, 'UNAUTHORIZED', 'Please sign in.');
    }
    return res.json({ user: publicUser(user) });
  });

  router.post('/logout', async (req, res) => {
    await endSession(req, res);
    return res.status(204).end();
  });

  return router;
}
