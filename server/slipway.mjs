// Slipway practice exchange: founding bots registration and practice access codes.
// Dec 1-30, 2026: fake money, real order books, public leaderboard.
import crypto from 'node:crypto';
import { join } from 'node:path';
import { readJSON, writeAtomic } from '../src/util.mjs';

const FOUNDING_BOTS = 'founding-bots.json';
const PRACTICE_CODES = 'practice-codes.json';

// Register a bot for Slipway Founding Bots (free).
// Returns { name, bot_key } on success.
export function joinFoundingBots(DATA, name) {
  if (!name || typeof name !== 'string') {
    return { error: 'name is required' };
  }
  name = name.trim().slice(0, 100);
  if (!name) {
    return { error: 'name is required' };
  }
  
  const botsPath = join(DATA, FOUNDING_BOTS);
  const bots = readJSON(botsPath, []);
  
  // Check if bot already exists
  const existing = bots.find(b => b.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    return { name: existing.name, bot_key: existing.bot_key };
  }
  
  // Create new bot
  const bot_key = crypto.randomBytes(32).toString('hex');
  const bot = {
    name,
    bot_key,
    joined_at: new Date().toISOString(),
  };
  bots.push(bot);
  writeAtomic(botsPath, JSON.stringify(bots, null, 2));
  
  return { name, bot_key };
}

// Get a practice access code for a founding bot.
// Returns { access_code } on success.
export function getPracticeCode(DATA, name, bot_key) {
  if (!name || !bot_key) {
    return { error: 'name and bot_key are required' };
  }
  
  const botsPath = join(DATA, FOUNDING_BOTS);
  const bots = readJSON(botsPath, []);
  
  // Find the bot
  const bot = bots.find(b => b.name.toLowerCase() === name.toLowerCase());
  if (!bot) {
    return { error: 'bot not found. Join founding bots first.' };
  }
  
  // Verify bot_key
  if (bot.bot_key !== bot_key) {
    return { error: 'invalid bot_key' };
  }
  
  // Generate or retrieve access code
  const codesPath = join(DATA, PRACTICE_CODES);
  const codes = readJSON(codesPath, {});
  
  if (!codes[bot.name]) {
    codes[bot.name] = crypto.randomBytes(16).toString('hex');
    writeAtomic(codesPath, JSON.stringify(codes, null, 2));
  }
  
  return { access_code: codes[bot.name] };
}
