/**
 * lib/docs/pages/zkpassport.ts: /docs/zkpassport, a technical note on how ZKPassport works and how
 * Ledger Chat uses it to hold one person to one account (3 Dec 2026).
 *
 * Sources, read on 3 Dec 2026:
 *  - ZKPassport circuits, github.com/zkpassport/circuits at 2e0bcec (18 Nov 2026):
 *    src/noir/lib/commitment/{csc-to-dsc,dsc-to-id,integrity-to-disclosure,scoped-nullifier},
 *    src/noir/lib/commitment/common (calculate_private_nullifier, calculate_scoped_nullifier,
 *    calculate_certificate_root_v1), src/noir/bin/{sig-check,data-check,disclose,facematch,main/outer}.
 *  - docs.zkpassport.id: FAQ, API reference, Private FaceMatch, Dev Mode, Client-Server, Changelog.
 *  - Ledger Chat: lib/personhood/{config,verify,keys,store,pass,identity-local}.ts,
 *    app/api/personhood/{challenge,verify}/route.ts, components/connect/PersonhoodVerify.tsx,
 *    docs/PERSONHOOD.md.
 * Every parameter Ledger Chat sets is read from lib/personhood/config.ts, so the page cannot drift
 * from the code; test/unit/docs/zkpassport-page.test.ts checks the rest against the source files.
 */
import type { DocPage } from "../types";
import {
  PERSONHOOD_CHALLENGE_TTL_MS,
  PERSONHOOD_DISCLOSED,
  PERSONHOOD_PASS_TTL_S,
  PERSONHOOD_SCOPE,
  PERSONHOOD_VERIFIED_TTL_MS,
} from "@/lib/personhood/config";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

export const ZKPASSPORT_PAGE_DATE = "2026-12-03";

const CHALLENGE_MIN = Math.round(PERSONHOOD_CHALLENGE_TTL_MS / 60_000);
const VERIFIED_MIN = Math.round(PERSONHOOD_VERIFIED_TTL_MS / 60_000);
const PASS_H = Math.round(PERSONHOOD_PASS_TTL_S / 3600);
const DISCLOSED = PERSONHOOD_DISCLOSED.map((k) => `\`${k}\``).join(", ");

/** The chain of trust inside every electronic passport and ID card (ICAO Doc 9303). */
const TRUST_CHAIN = `flowchart LR
  CSCA[Country signing CA<br/>one per state]:::dark --> DSC[Document signer<br/>certificate]
  DSC --> SOD[Security object<br/>signed hashes]
  SOD --> DG1[DG1<br/>printed data]
  SOD --> DG2[DG2<br/>face image]
  Reg[ZKPassport registry<br/>Merkle root]:::accent -.-> CSCA`;

/** The four subproofs and the commitments that chain them. */
const CIRCUIT_CHAIN = `flowchart TB
  Root[Registry root<br/>public input]:::accent --> A
  A[A. CSCA to DSC<br/>signature and leaf]:::dark -->|commitment| B[B. DSC to document<br/>SOD signature]
  B -->|commitment| C[C. Integrity<br/>DG1 and DG2 hashes]
  C -->|commitment| D[D. Disclosure<br/>fields and identifier]:::ok
  D --> Out[Public outputs<br/>scoped identifier]:::ok
  D -.-> Agg[Outer proof<br/>for onchain checks]:::muted`;

/** How the unique identifier is derived. */
const NULLIFIER = `flowchart LR
  Chip[DG1, eContent,<br/>SOD signature]:::dark --> PN[Private identifier<br/>Poseidon2]
  Dom[Hash of the domain<br/>ledgerchat.org]:::accent --> SN
  Sc[Hash of the scope<br/>${PERSONHOOD_SCOPE}]:::accent --> SN
  PN --> SN[Scoped identifier<br/>Poseidon2]:::ok
  SN --> Doc[Ledger Chat docKey<br/>HMAC-SHA256]:::ok`;

/** The whole verification, as Ledger Chat runs it. */
const SEQUENCE = `sequenceDiagram
  autonumber
  actor P as You
  participant B as Browser<br/>ledgerchat.org
  participant S as Ledger Chat<br/>server
  participant Z as ZKPassport app<br/>your phone
  B->>S: Ask for a request
  S-->>B: Single-use nonce, HttpOnly cookie
  B->>Z: QR code or app link
  P->>Z: Hold the document to the phone
  Note over Z: Reads the chip, checks the face,<br/>builds the proofs on the phone
  Z-->>B: Proofs and disclosed fields, through the bridge
  B->>S: Proofs, result and nonce
  Note over S: Burns the nonce, rebuilds the query,<br/>verifies, derives two fingerprints
  S-->>B: Verified, one account bound`;

/** What lives where after a verification. */
const STORAGE = `flowchart LR
  Phone[Your phone<br/>document data, face]:::dark --> Proof[Proofs<br/>reveal four fields]
  Proof --> Card[Your browser<br/>encrypted identity card]:::ok
  Proof --> Srv[Ledger Chat server<br/>fields in memory only]
  Srv --> Keep[Kept: two fingerprints<br/>and the shown name]:::ok
  Srv -.-> Gone[Not kept: surname, birth date,<br/>nationality, document]:::muted`;

export const zkpassportPage: DocPage = {
  slug: "zkpassport",
  href: "/docs/zkpassport",
  label: "ZKPassport",
  title: "ZKPassport: proving one real person without keeping their document",
  summary:
    "A technical note on how ZKPassport turns the chip of a passport or ID card into zero-knowledge proofs, how its unique identifier is derived, and how Ledger Chat uses it to hold each person to exactly one account.",
  keywords: ["zkpassport", "zk passport", "personhood", "proof of personhood", "sybil", "nullifier", "unique identifier", "passport", "id card", "nfc", "icao", "9303", "face match", "liveness", "noir", "ultrahonk", "barretenberg", "gold tick", "one person one account", "obsidion"],
  updated: ZKPASSPORT_PAGE_DATE,
  blocks: [
    {
      t: "hint",
      tone: "info",
      title: "Abstract",
      text: OPEN ? "A verified Ledger Chat account belongs to one real person. Verifying is optional for chatting. The verification uses [ZKPassport](https://zkpassport.id): the person's phone reads the chip of their passport or national ID card, checks the issuing state's signature, compares their live face with the chip photo, and produces zero-knowledge proofs of only what Ledger Chat asks for. This note describes the cryptography of that protocol from its circuits, the exact query Ledger Chat sends, the checks its server performs, what is stored and where, the attacks the design answers, and the limits that remain." : "Every Ledger Chat account belongs to one verified person. The verification uses [ZKPassport](https://zkpassport.id): the person's phone reads the chip of their passport or national ID card, checks the issuing state's signature, compares their live face with the chip photo, and produces zero-knowledge proofs of only what Ledger Chat asks for. This note describes the cryptography of that protocol from its circuits, the exact query Ledger Chat sends, the checks its server performs, what is stored and where, the attacks the design answers, and the limits that remain.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "What this page does not claim",
      text: "ZKPassport does not make a person anonymous to Ledger Chat: the proof discloses four fields to our server for the duration of one request. It does not detect a document reported lost or stolen. It is an external protocol, run by its own team, and Ledger Chat is not made or operated by ZKPassport.",
    },

    { t: "h2", text: "1. The problem", id: "problem" },
    {
      t: "p",
      text: "A messenger that pays, votes and moderates needs to know that each account is a different human being, or one person can open a thousand accounts and outvote, spam or defraud everyone else (a Sybil attack). The usual answer, a company that collects a photo of the document and a selfie, creates a store of identity documents that can be breached, sold or subpoenaed. ZKPassport answers the same question with a proof: the service learns that a valid document exists, that its holder is present, and the few facts it asked for, and nothing else.",
    },
    {
      t: "p",
      text: "ZKPassport was built by Obsidion; Aztec Labs acquired Obsidion in May 2026 and committed to keeping the protocol open source ([The Block, 27 May 2026](https://www.theblock.co/post/402745/aztec-labs-acquires-zkpassport-keep-privacy-protocol-ios-mobile-app-open-source)). Its proofs are written in Noir and proved with UltraHonk on Barretenberg, the same proving stack that Aztec uses, on the person's phone ([ZKPassport FAQ](https://docs.zkpassport.id/faq)).",
    },

    { t: "h2", text: "2. The electronic document", id: "document" },
    {
      t: "p",
      text: "Most passports issued since the mid-2000s, and many national ID cards and residence permits, carry a contactless chip defined by ICAO Doc 9303. The chip opens only with a key derived from the data printed on the document (BAC or PACE), so a document in a closed pocket cannot be read from a distance. Inside, the data is split into data groups, and the issuing state signs a summary of them.",
    },
    {
      t: "defs",
      items: [
        { term: "DG1", text: "The machine readable zone: document type, issuing state, names, nationality, date of birth, sex, document number and expiry date." },
        { term: "DG2", text: "The face image of the holder, the reference for the face match." },
        { term: "SOD and eContent", text: "The document security object. Its eContent lists a hash of every data group; its signed attributes carry a hash of the eContent; the signature over them is made by the document signer." },
        { term: "DSC", text: "The document signer certificate, the key that signs a batch of documents. States rotate it every few weeks or months." },
        { term: "CSCA", text: "The country signing certificate authority, the root of trust of one state, which signs its document signers." },
        { term: "Passive authentication", text: "Checking that chain: CSCA signs the DSC, the DSC signs the SOD, the SOD's hashes match the data groups. A change to a single byte of DG1 or DG2 breaks it." },
      ],
    },
    { t: "diagram", title: "Chain of trust", code: TRUST_CHAIN, caption: "Each state's root signs its document signers, a signer signs the security object, and the security object fixes the hash of every data group. ZKPassport proves the CSCA is one of the roots in its registry." },

    { t: "h2", text: "3. From the chip to a proof", id: "flow" },
    {
      t: "steps",
      items: [
        { title: "Reading", text: "The ZKPassport app opens the chip over NFC and reads DG1, DG2 and the SOD, together with the document signer certificate." },
        { title: "Face match", text: "When the request asks for it, the app compares the live face in front of the camera with DG2, with machine learning models that run on the phone. The strict mode adds an extended liveness check against someone else's photo or an image held up to the camera." },
        { title: "Device attestation", text: "The app runs the face match only on a device that Apple App Attest or Google Play Integrity vouches for, and the attestation enters the proof." },
        { title: "Proving", text: "The phone builds a chain of proofs, at least four, usually in about ten seconds. The document data never leaves it." },
        { title: "Delivery", text: "The proofs and the disclosed fields travel to the page that asked, through ZKPassport's bridge, and the page sends them to the service's server to be checked." },
      ],
    },

    { t: "h2", text: "4. The circuits", id: "circuits" },
    {
      t: "p",
      text: "A single circuit that checked a certificate chain, a document signature, every hash and every disclosure would be too large for a phone. ZKPassport splits the work into four subproofs. Each one checks one link and ends by committing to the values the next one needs, with a fresh salt, as a Poseidon2 hash. The next subproof must reproduce exactly that commitment from its own private inputs, so the four proofs speak about the same document without revealing it.",
    },
    {
      t: "table",
      head: ["Subproof", "What it proves", "What it passes on"],
      strongFirst: true,
      rows: [
        ["A. CSCA to DSC", "The CSCA signed the document signer certificate, and the CSCA is a leaf of the certificate tree whose root equals the public registry root.", "Commitment to the salt, the country and the DSC body."],
        ["B. DSC to document", "The DSC signed the SOD's signed attributes. It also computes the private identifier from DG1, the eContent and the SOD signature.", "Commitment to the country, signed attributes, DG1, eContent and private identifier."],
        ["C. Integrity", "The hashes of DG1 and DG2 match the eContent, and the eContent matches the signed attributes.", "Commitment to DG1, the expiry date, the hash of DG2 and the private identifier."],
        ["D. Disclosure", "Only the requested fields are revealed or compared (age, nationality, names, dates), and the scoped identifier is computed.", "Public outputs: disclosed values, current date, scope hashes, identifier type and scoped identifier."],
      ],
    },
    { t: "diagram", title: "Four subproofs, one document", code: CIRCUIT_CHAIN, caption: "Commitments chain the subproofs. For onchain checks an outer proof aggregates them into one." },
    {
      t: "p",
      text: "The signature circuits exist for RSA (PKCS#1 v1.5 and PSS) and for ECDSA over the NIST and Brainpool curves, with SHA-1 to SHA-512 and certificate bodies of up to 1,600 bytes, because every state chose its own parameters. Which circuits are valid is itself recorded in a circuit registry, so a verifier accepts only circuits that ZKPassport published.",
    },

    { t: "h2", text: "5. The unique identifier", id: "identifier" },
    {
      t: "p",
      text: "To stop one document from opening two accounts, the proof must carry something stable for that document, yet useless anywhere else. Subproof B derives a private identifier from data only the document has, and subproof D binds it to the service:",
    },
    {
      t: "code",
      label: "Derivation, from src/noir/lib/commitment/common",
      code: "private_id = Poseidon2(DG1 || eContent || SOD signature)\nscoped_id  = Poseidon2(private_id, H(domain), H(scope))\n\nsalted mode (not used by Ledger Chat):\nscoped_id  = Poseidon2(private_id, H(domain), H(scope), oprf_secret)",
    },
    {
      t: "ul",
      items: [
        "**Stable.** The same document, domain and scope always give the same identifier, so a second attempt is recognised.",
        "**Unlinkable across services.** Another domain or scope gives an unrelated value: two services cannot match their users by comparing identifiers.",
        "**Per document, not per person.** A passport and an ID card of the same person give two identifiers. Section 8 explains how Ledger Chat closes that gap.",
        "**Test documents are visible.** Every mock document of the dev mode gives the identifier 1 and a mock identifier type, which Ledger Chat refuses in production.",
      ],
    },
    { t: "diagram", title: "Derivation of the identifier", code: NULLIFIER, caption: "Ledger Chat fixes the domain and the scope, so the same document always lands on the same fingerprint." },

    { t: "h2", text: "6. The certificate registry", id: "registry" },
    {
      t: "p",
      text: "A proof that a document was signed by some key is worthless; it must have been signed by a state. ZKPassport keeps the country signing certificates in a Merkle tree, together with a revocation tree and a master list tree, and publishes the root on Ethereum. Subproof A recomputes that root from the certificate it uses and a hash path, and the verifier checks that the root was valid on the date of the proof. Anyone can browse the roots and certificates in the [registry explorer](https://registry.zkpassport.id).",
    },
    {
      t: "code",
      label: "Registry root, from calculate_certificate_root_v1",
      code: "state_root    = Poseidon2(certificate_tree_root, revocation_tree_root, masterlist_tree_root)\nregistry_root = Poseidon2(schema_version || timestamp, state_root)",
    },
    {
      t: "p",
      text: "The circuit source states that the revocation and master list roots are bound into the registry root, but that their contents are not yet checked inside subproof A. A revoked signer is therefore excluded by removing it from the certificate tree, not by a revocation check in the proof.",
    },

    { t: "h2", text: "7. Private face match", id: "face-match" },
    {
      t: "p",
      text: "A valid document proves that a person exists, not that the person holding the phone is that person. The face match closes the gap: the app compares the live face with DG2 on the device, and in strict mode adds an extended liveness check. Neither the face nor the photo leaves the phone. Because a modified app could simply claim success, the circuits for iOS and Android check the platform's attestation (Apple App Attest or Google Play Integrity), so the result comes from the genuine ZKPassport app on a genuine device. Ledger Chat requires the strict mode.",
    },

    { t: "h2", text: "8. How Ledger Chat uses it", id: "ledger-chat" },
    {
      t: "p",
      text: (OPEN ? "An account passes ZKPassport for the verified seal and before it joins a payments beta or sends cUSDC; chatting needs only a passkey." : "Every account passes ZKPassport before it can use the app.") + " The request is built in the browser and rebuilt, identically, on the server, from one function that both sides share (`applyPersonhoodQuery`).",
    },
    {
      t: "table",
      head: ["Parameter", "Value", "Why"],
      strongFirst: true,
      rows: [
        ["Domain", "`ledgerchat.org`, fixed", "A second host name would give the same document a second identifier."],
        ["Scope", `\`${PERSONHOOD_SCOPE}\``, "Never changed in place: changing it would change every identifier."],
        ["Disclosed", DISCLOSED, "Names and birth date make the person fingerprint; nationality is only for the person's own identity card."],
        ["Face match", "`strict`", "A borrowed document does not pass."],
        ["Bound data", "`user_address` when signed in, and `custom_data` = the request nonce", "The proof is valid for this account and this request only."],
        ["Identifier type", "Non-salted", "Mock identifiers are refused outside local development."],
      ],
    },
    { t: "diagram", title: "One verification, end to end", code: SEQUENCE, caption: "The proofs reach the server through the person's browser; the server trusts nothing it did not recompute." },
    {
      t: "steps",
      items: [
        { title: "Request", text: `The server issues a single-use nonce, valid for ${CHALLENGE_MIN} minutes, and ties it to the browser with an HttpOnly cookie. Only the newest request of an account can complete.` },
        { title: "Order of checks", text: "The nonce in the body must match the cookie; a verification slot is taken; then the nonce is burnt, so each request gets exactly one attempt, even under concurrent calls." },
        { title: "Verification", text: "The server rebuilds the query, never taking it from the client, and runs the SDK's verify() with the fixed domain and scope. If the local verifier fails to run, the same proofs are sent to ZKPassport's verifier API." },
        { title: "Extra checks", text: "On top of verify(): a non-salted identifier, the strict face match passed, the bound address equals the signed-in account, the bound nonce equals this request, and names and birth date are present." },
        { title: "Binding", text: `Signed in, the account is bound at once. Signed out, the two fingerprints wait on the request for ${VERIFIED_MIN} minutes until one passkey touch opens or creates the account in the same browser.` },
        { title: "Access", text: `A signed HttpOnly pass (HS256, ${PASS_H} hours) lets the middleware admit the account to every page and API; the database row stays the source of truth.` },
      ],
    },

    { t: "h2", text: "9. One person, one account", id: "uniqueness" },
    {
      t: "p",
      text: "The scoped identifier is per document. A person with a passport and an ID card would hold two, so Ledger Chat derives two fingerprints, each with a server secret that never leaves the server:",
    },
    {
      t: "code",
      label: "lib/personhood/keys.ts",
      code: `docKey    = HMAC-SHA256(secret, "hl/personhood/doc/v1|${PERSONHOOD_SCOPE}|" + scoped_id)\npersonKey = HMAC-SHA256(secret, "hl/personhood/person/v1|" + sorted name tokens + "|" + birth date)`,
    },
    {
      t: "p",
      text: "Names are reduced to upper-case Latin letters without accents and sorted, so the order of names and the spelling of diacritics do not matter. The wallet, the docKey and the personKey are each a UNIQUE column, so the database itself refuses a second account, even when two requests race. Without the secret, a stolen table cannot be tested against guessed names and birth dates.",
    },

    { t: "h2", text: "10. What is stored, and where", id: "storage" },
    {
      t: "table",
      head: ["Place", "What it holds"],
      strongFirst: true,
      rows: [
        ["Your phone", "The document data and the face, in the ZKPassport app. They never leave it."],
        ["Your browser", "Your identity card (names, birth date, nationality), encrypted with AES-GCM under a non-extractable key in IndexedDB, on the device where you verified. You can remove it."],
        ["Ledger Chat server", "Your account address, two 64-character fingerprints, and the name shown with the gold tick: first given name and surname initial. Nothing else from the document, and nothing is logged."],
        ["Blockchain", "Nothing. Ledger Chat writes no verification onchain."],
      ],
    },
    { t: "diagram", title: "Where the data goes", code: STORAGE, caption: "Four fields reach our server for one request; two fingerprints and the shown name remain." },

    { t: "h2", text: "11. Attacks and answers", id: "threats" },
    {
      t: "table",
      head: ["Attack", "Answer"],
      strongFirst: true,
      rows: [
        ["Forged or edited document", "Passive authentication inside the proof, up to a state root in the registry."],
        ["Someone else's document", "Strict face match with liveness, on an attested device."],
        ["Replaying a proof", "The proof is bound to a single-use nonce that the server burns before verifying."],
        ["A proof made for another account", "The proof is bound to the signed-in address, and the server compares them."],
        ["A second account with the same document", "The docKey is UNIQUE in the database."],
        ["A second account with another document", "The personKey, from names and birth date, is UNIQUE too."],
        ["A modified query from the browser", "The server rebuilds the query and the scope itself."],
        ["Test documents", "Mock identifiers are accepted only in local development, never in production."],
        ["A breach of our database", "No names, birth dates or documents to leak; the fingerprints are keyed."],
        ["Flooding the verifier", "Rate limits per client and a bounded verification queue."],
      ],
    },

    { t: "h2", text: "12. Limits", id: "limits" },
    {
      t: "ul",
      items: [
        "**Lost and stolen documents** are not checked by ZKPassport or by Ledger Chat. The face match makes a stolen document hard to use.",
        "**Two documents with different spellings of the name** can still give two accounts; same names and birth date are caught.",
        "**Two different people with the same names and birth date** collide: the second is refused and needs a manual review, which is not built yet.",
        "**The verifier API.** When the local verifier cannot run, the proofs go to ZKPassport's verifier; the proofs reveal only the four fields above.",
        "**An external service.** The SDK, the app, the bridge and the certificate registry are run by the ZKPassport team.",
        "**A chip is required.** Documents without NFC, and phones without NFC, cannot take part.",
        "**XMTP is a public network.** The requirement governs Ledger Chat's app and APIs; it cannot stop software that speaks to the XMTP network directly with its own keys.",
        "**Revocation inside the proof** is not yet checked by the circuits, as section 6 describes.",
      ],
    },

    { t: "h2", text: "13. How to check this yourself", id: "verify" },
    {
      t: "ul",
      items: [
        "The query both sides build: `lib/personhood/config.ts`, `applyPersonhoodQuery`.",
        "The server checks: `lib/personhood/verify.ts` and `app/api/personhood/verify/route.ts`.",
        "The fingerprints: `lib/personhood/keys.ts`; the UNIQUE constraints: `lib/personhood/store.ts` and the migration `20261128220000_personhood`.",
        "The identity card on your device: `lib/personhood/identity-local.ts`.",
        "The circuits: [github.com/zkpassport/circuits](https://github.com/zkpassport/circuits), `src/noir/lib/commitment`.",
      ],
    },

    { t: "h2", text: "References", id: "references" },
    {
      t: "ul",
      items: [
        "ICAO Doc 9303, Machine Readable Travel Documents, parts 10 and 11 (logical data structure and security mechanisms).",
        "[ZKPassport documentation](https://docs.zkpassport.id): [FAQ](https://docs.zkpassport.id/faq), [API reference](https://docs.zkpassport.id/api), [Private FaceMatch](https://docs.zkpassport.id/examples/facematch), [Dev Mode](https://docs.zkpassport.id/getting-started/dev-mode).",
        "[ZKPassport circuits](https://github.com/zkpassport/circuits), read at commit 2e0bcec (18 Nov 2026).",
        "[ZKPassport registry explorer](https://registry.zkpassport.id).",
        "[Aztec Labs acquires ZKPassport](https://www.theblock.co/post/402745/aztec-labs-acquires-zkpassport-keep-privacy-protocol-ios-mobile-app-open-source), The Block, 27 May 2026.",
        "Ledger Chat: [Accounts and sign in](/docs/identity), [Data inventory](/docs/data-inventory), [Security model](/docs/security-model).",
      ],
    },
  ],
};
