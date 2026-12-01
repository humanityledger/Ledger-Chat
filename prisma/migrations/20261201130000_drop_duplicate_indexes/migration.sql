-- Drop secondary indexes that duplicate a unique index on the same column (Railway audit, 1 Dec 2026).
-- Every write updated both; lookups keep using the unique index.

DROP INDEX IF EXISTS "AuthUser_email_idx";
DROP INDEX IF EXISTS "AuthUser_username_idx";
DROP INDEX IF EXISTS "AuthUser_walletAddress_idx";
DROP INDEX IF EXISTS "CallRoom_roomId_idx";
DROP INDEX IF EXISTS "CallRoomToken_token_idx";
DROP INDEX IF EXISTS "Community_joinCode_idx";
DROP INDEX IF EXISTS "GamificationRecord_userId_idx";
DROP INDEX IF EXISTS "PushSubscription_walletAddress_idx";
DROP INDEX IF EXISTS "QDCreditLedger_txRef_idx";
DROP INDEX IF EXISTS "SocialVerification_walletAddress_idx";
DROP INDEX IF EXISTS "TelegramAlert_walletAddress_idx";
DROP INDEX IF EXISTS "UserSettings_walletAddress_idx";
DROP INDEX IF EXISTS "VirtualCard_userId_idx";
DROP INDEX IF EXISTS "WalletAnalytics_address_idx";
DROP INDEX IF EXISTS "ZkNullifier_nullifierHash_idx";
