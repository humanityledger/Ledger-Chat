/*
 * When does your phone wake up? The leak that metadata-private messaging has never closed.
 * (docs/research/WAKEUP_PRIVACY.md)
 *
 *   gcc -O3 -march=native -o /tmp/presence scripts/blind/presence.c -lm && /tmp/presence [seeds]
 *
 * Systems that hide who talks to whom (Talek ACSAC'20, Express USENIX'21, Myco S&P'25) assume a client that is always
 * online. A phone is not: it sleeps, and it is woken through Apple or Google, who see which app was woken, on which
 * device and when. Apple's documentation asks for no more than two or three background wake-ups an hour, and its
 * engineers put it lower: one or two an hour across every application on the device, none of them guaranteed. So the
 * question is not "can metadata be hidden" but: with a schedule a platform barely delivers, how much is left?
 *
 * What the attacker sees, per device and per minute: 0 asleep, 1 a scheduled wake-up, 2 the application is open. Both
 * adversaries see exactly this: the push provider from its delivery log, our own mailbox server from the requests.
 *
 * The attack counts the minutes when one device was active and another became active within W minutes, against what
 * independence would give, as a z-score, which is what stops the most talkative person from being everybody's answer.
 * It does that for two ways of looking (every event, or only the minutes the application is open), for five lags, and
 * in both directions, because who answered whom is not known in advance -- and then keeps whichever of those ten
 * attacks did best, which is more than it could know to do. That hindsight raises its floor above pure chance, so the
 * programme also runs every design against a pairing drawn at random, where there is nothing to find: that floor, and
 * not chance, is the line to read the results against.
 *
 * It is a simulation. Its numbers are worth exactly what its model is worth, and every parameter is below and swept.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { MIN_PER_DAY = 1440, MAX_DAYS = 28, MAX_USERS = 512, MAX_LAG = 60 };

typedef struct {
  int users;              /* even: 2i and 2i+1 are the pair that talks */
  int days;
  double opens_per_day;   /* times a person picks the phone up for this application, with nothing waiting */
  double session_min;     /* mean minutes an application session lasts */
  double convs_per_day;   /* conversations between the pair */
  double turns;           /* mean turns in one */
  double answer_p;        /* chance of opening the application on seeing there is a message */
  int awake_from, awake_to;
} Life;

typedef enum { REACTIVE, FIXED, FIXED_FG, FIXED_LINGER, FIXED_DECOY, FIXED_ALL, POLICIES } Policy;
static const char *NAME[POLICIES] = {
  "today's messengers", "schedule, app never opened", "schedule + app opened", "+ linger after closing", "+ decoy sessions", "+ one read per wake-up",
};
/* Each device's schedule starts at its own random minute instead of the same one for everybody. */
static int aligned = 1;
/* The attack is scored against a pairing drawn at random instead of the true one: it must then find nothing. */
static int scramble = 0;
static int truth_of[MAX_USERS];
/* The minute of the hour each device's schedule falls on: the same for everybody when aligned. */
static int phase_of[MAX_USERS];
/* Which scheduled wake-ups the platform actually delivered. Apple throttles background wake-ups to one or two an hour
   across every application on the device and guarantees none of them, so a schedule on paper is not a schedule on a
   phone. What matters for privacy is that the throttling depends on the state of the device and not on our traffic. */
static uint8_t *woke;
static double wait_sum, wait_n, wait_p95[64]; static int wait_hist[1441];

static uint64_t s0, s1;
static inline uint64_t rnd(void) { uint64_t x = s0, y = s1; s0 = y; x ^= x << 23; s1 = x ^ y ^ (x >> 17) ^ (y >> 26); return s1 + y; }
static inline double uni(void) { return (double)(rnd() >> 11) * 0x1.0p-53; }
static inline double expo(double m) { double u = uni(); return -m * log(u > 1e-300 ? u : 1e-300); }
static inline int poisson(double lam) { if (lam > 60) return (int)(lam + sqrt(lam) * (uni() * 2 - 1) * 1.7); double L = exp(-lam), p = 1; int k = 0; do { k++; p *= uni(); } while (p > L); return k - 1; }
static void seed(int s) { s0 = 0x243F6A8885A308D3ull ^ (uint64_t)(s + 1) * 0x9E3779B97F4A7C15ull; s1 = 0x13198A2E03707344ull + s; for (int i = 0; i < 8; i++) rnd(); }

static uint8_t *obs;
static inline uint8_t *O(int u, int T) { return obs + (size_t)u * T; }
static inline int in_hours(const Life *L, int t) { int h = (t / 60) % 24; return h >= L->awake_from && h < L->awake_to; }
static void session(uint8_t *o, int T, int at, double mins) { int n = (int)(expo(mins) + 1); for (int i = 0; i < n && at + i < T; i++) if (at + i >= 0) o[at + i] = 2; }

/*
 * One run. `period`: minutes between scheduled wake-ups (0 = none, today's messengers). `linger`: mean extra minutes the
 * application keeps reading after it is closed. `decoys`: sessions a day the device opens with nobody there.
 * FIXED_ALL also reads everything at the scheduled wake-up, so seeing a message does not change what the device does.
 */
static double drop_p = 0;

static void simulate(const Life *L, Policy p, int period, double linger, double decoys) {
  const int T = L->days * MIN_PER_DAY;
  memset(obs, 0, (size_t)L->users * T);
  memset(phase_of, 0, sizeof phase_of);
  memset(woke, 0, (size_t)L->users * MAX_DAYS * MIN_PER_DAY);
  wait_sum = wait_n = 0; memset(wait_hist, 0, sizeof wait_hist);
  if (p != REACTIVE)
    for (int u = 0; u < L->users; u++) {
      uint8_t *o = O(u, T);
      int phase = phase_of[u] = aligned ? 0 : (int)(uni() * period);
      for (int t = phase; t < T; t += period)
        if (uni() >= drop_p) { o[t] = 1; woke[(size_t)u * MAX_DAYS * MIN_PER_DAY + t] = 1; }
    }

  for (int u = 0; u < L->users; u++) {
    uint8_t *o = O(u, T);
    int n = poisson(L->opens_per_day * L->days);
    for (int i = 0; i < n; i++) { int t = (int)(uni() * T); if (in_hours(L, t)) session(o, T, t, L->session_min); }
    if (p >= FIXED_DECOY) { int d = poisson(decoys * L->days); for (int i = 0; i < d; i++) session(o, T, (int)(uni() * T), L->session_min); }
  }
  /* Conversations: turn by turn. Today each turn wakes the other at once; with a schedule it waits for the next one. */
  for (int a = 0; a < L->users; a += 2) {
    int convs = poisson(L->convs_per_day * L->days);
    for (int c = 0; c < convs; c++) {
      int t = (int)(uni() * T);
      if (!in_hours(L, t)) continue;
      int who = a + (rnd() & 1), turns = 1 + poisson(L->turns);
      for (int k = 0; k < turns && t < T; k++) {
        uint8_t *me = O(who, T), *you = O(who ^ 1, T);
        if (p == REACTIVE) {
          session(me, T, t, L->session_min);
          you[t] = you[t] ? you[t] : 1;          /* the push wakes them the moment the message is sent */
          if (uni() >= L->answer_p) break;
          t += 1 + (int)expo(2.0);
        } else {
          if (p >= FIXED_FG) session(me, T, t, L->session_min);
          int you_id = who ^ 1;
          int next = t + 1 + ((phase_of[you_id] - (t + 1)) % period + period) % period;  /* their own next wake-up */
          const uint8_t *wk = woke + (size_t)you_id * MAX_DAYS * MIN_PER_DAY;
          while (next < T && !wk[next]) next += period;  /* a wake-up the platform dropped is simply the next one */
          if (next >= T) break;
          wait_sum += next - t; wait_n++;
          { int d = next - t; wait_hist[d > 1440 ? 1440 : d]++; }
          if (uni() >= L->answer_p) break;
          /* Seeing a message, the person opens the application: that is the leak a schedule alone does not close.
             With FIXED_ALL the device reads at the wake-up and the person answers at their own pace, not at the wake-up. */
          t = (p == FIXED_ALL) ? next + (int)expo(25.0) : next + (int)(uni() * 2);
        }
        who ^= 1;
      }
    }
  }
  if (p >= FIXED_LINGER) {
    for (int u = 0; u < L->users; u++) {
      uint8_t *o = O(u, T);
      for (int t = 1; t < T; t++) if (o[t - 1] == 2 && o[t] != 2) { int n = (int)expo(linger); for (int i = 0; i < n && t + i < T; i++) o[t + i] = 2; t += n > 0 ? n : 0; }
    }
  }
}

/*
 * The attack. Each device's open-application minutes are a bitset. The attacker smears the candidate's bitset forward by
 * W minutes (so "v became active within W minutes after u" counts) and compares the overlap with what independence
 * would give, as a z-score; it keeps the best W. The z-score is what stops the most talkative person from being
 * everybody's answer. W = 0 is plain co-occurrence; the larger W catch an answer that waits for the next wake-up.
 */
typedef struct { double top1, mrr; } Score;
enum { WORDS = (MAX_DAYS * MIN_PER_DAY + 63) / 64, SMEARS = 5 };
static const int SMEAR_W[SMEARS] = { 0, 2, 10, 30, 60 };
/* Two views for the attacker: every event, or only the minutes the application is open. */
enum { VIEW_ALL, VIEW_OPEN, VIEWS };
static uint64_t *bits, *smeared;
static inline uint64_t *B(int view, int u) { return bits + ((size_t)view * MAX_USERS + u) * WORDS; }

/* bit t of `out` is set when any of src[t..t+w] is set. Plain and obviously right: w shifts of one. */
static void smear(const uint64_t *src, uint64_t *out, int w, int words) {
  memcpy(out, src, (size_t)words * 8);
  for (int k = 0; k < w; k++)
    for (int i = 0; i < words; i++) {
      uint64_t hi = out[i] >> 1, lo = (i + 1 < words) ? out[i + 1] << 63 : 0;
      out[i] |= hi | lo;
    }
}
static inline int popcnt(const uint64_t *x, int words) { int n = 0; for (int i = 0; i < words; i++) n += __builtin_popcountll(x[i]); return n; }
static inline int popand(const uint64_t *x, const uint64_t *y, int words) { int n = 0; for (int i = 0; i < words; i++) n += __builtin_popcountll(x[i] & y[i]); return n; }

static Score attack(const Life *L, int days) {
  const int T = L->days * MIN_PER_DAY, use = days * MIN_PER_DAY, words = (use + 63) / 64;
  static int32_t n_act[VIEWS][MAX_USERS];
  static double row[MAX_USERS];
  for (int view = 0; view < VIEWS; view++)
    for (int u = 0; u < L->users; u++) {
      uint64_t *b = B(view, u);
      memset(b, 0, (size_t)WORDS * 8);
      const uint8_t *o = O(u, T);
      for (int t = 0; t < use; t++) if (view == VIEW_ALL ? o[t] : o[t] == 2) b[t >> 6] |= 1ull << (t & 63);
      n_act[view][u] = popcnt(b, words);
    }
  Score best = { 0, 0 };
  /* Ten attacks: every way of looking crossed with every lag. The attacker keeps the one that did best, which is more
     than it could know to do; a design that survives that survives an attacker with hindsight. */
  for (int view = 0; view < VIEWS; view++)
    for (int w = 0; w < SMEARS; w++) {
      for (int v = 0; v < L->users; v++) smear(B(view, v), smeared + (size_t)v * WORDS, SMEAR_W[w], words);
      double right = 0, mrr = 0;
      for (int u = 0; u < L->users; u++) {
        const uint64_t *a = B(view, u);
        for (int v = 0; v < L->users; v++) {
          if (v == u) { row[v] = -1e30; continue; }
          const uint64_t *sb = smeared + (size_t)v * WORDS;
          double dens = (double)popcnt(sb, words) / use, e = n_act[view][u] * dens;
          row[v] = e < 1e-9 ? 0 : (popand(a, sb, words) - e) / sqrt(e);
        }
        int truth = truth_of[u], rank = 1, ties = 1;
        for (int v = 0; v < L->users; v++) {
          if (v == u || v == truth) continue;
          if (row[v] > row[truth]) rank++;
          else if (row[v] == row[truth]) ties++;
        }
        /* A tie is not a hit: the attacker gets the share it would get by guessing among the tied candidates. */
        if (rank == 1) right += 1.0 / ties;
        mrr += 1.0 / (rank + (ties - 1) / 2.0);
      }
      right /= L->users; mrr /= L->users;
      if (right > best.top1) { best.top1 = right; best.mrr = mrr; }
    }
  return best;
}

/* Bytes on the wire for one reading of a hall of 1,024 boxes, from lib/blind/{params,dpf,wire}.ts: 340 sent and 1,056
   received at each of the two servers. Measured by reading the constants, not estimated. */
static const double KB_PER_WAKE = 2.73;

static double battery_pct_day(double wakes, double kb, double rounds) {
  double j = wakes * (0.31 + 11.6 * 1.06 + kb * 0.0025 + rounds * 0.0026);
  return 100.0 * j / (11.5 * 3600.0);
}

static void set_truth(const Life *L) {
  for (int u = 0; u < L->users; u++) truth_of[u] = u ^ 1;
  if (!scramble) return;
  /* A pairing of the same shape, drawn at random: what the attack scores against when it should find nothing. */
  static int perm[MAX_USERS];
  for (int i = 0; i < L->users; i++) perm[i] = i;
  for (int i = L->users - 1; i > 0; i--) { int j = rnd() % (i + 1); int t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (int i = 0; i + 1 < L->users; i += 2) { truth_of[perm[i]] = perm[i + 1]; truth_of[perm[i + 1]] = perm[i]; }
}

typedef struct { Policy p; int period; double linger, decoys; int aligned, scramble; double drop; const char *label; } Row;

typedef struct { double mean, se; } Stat;
static double last_wait, last_p95;

static Stat run(const Life *L, Row r, int days, int seeds) {
  double acc = 0, sq = 0;
  for (int s = 0; s < seeds; s++) {
    seed(s);
    aligned = r.aligned; scramble = r.scramble; drop_p = r.drop;
    simulate(L, r.p, r.period, r.linger, r.decoys);
    set_truth(L);
    double x = 100 * attack(L, days).top1;
    acc += x; sq += x * x;
  }
  double m = acc / seeds, var = seeds > 1 ? (sq - seeds * m * m) / (seeds - 1) : 0;
  last_wait = wait_n > 0 ? wait_sum / wait_n : 0;
  { long long tot = 0, seen = 0; for (int i = 0; i <= 1440; i++) tot += wait_hist[i];
    for (int i = 0; i <= 1440; i++) { seen += wait_hist[i]; if (seen * 20 >= tot * 19) { last_p95 = i; break; } } }
  return (Stat){ m, var > 0 ? sqrt(var / seeds) : 0 };
}

static const char *pm(Stat s) {
  static char buf[4][32]; static int i;
  char *b = buf[i++ & 3];
  snprintf(b, 32, "%.1f±%.1f%%", s.mean, s.se);
  return b;
}

int main(int argc, char **argv) {
  Life L = { .users = 256, .days = 14, .opens_per_day = 25, .session_min = 2.5, .convs_per_day = 4,
             .turns = 5, .answer_p = 0.75, .awake_from = 7, .awake_to = 24 };
  int seeds = argc > 1 ? atoi(argv[1]) : 5;
  obs = malloc((size_t)MAX_USERS * MAX_DAYS * MIN_PER_DAY);
  woke = malloc((size_t)MAX_USERS * MAX_DAYS * MIN_PER_DAY);
  bits = malloc((size_t)VIEWS * MAX_USERS * WORDS * 8);
  smeared = malloc((size_t)MAX_USERS * WORDS * 8);
  const double chance = 100.0 / (L.users - 1);
  printf("# Who is my partner? %d people, an attacker who only sees when each phone is awake.\n", L.users);
  printf("# Chance alone: %.2f%%. Mean of %d runs. Scheduled wake-ups every 20 minutes.\n\n", chance, seeds);

  printf("## Controls: the attack must win where winning is possible, and find nothing where there is nothing.\n");
  Row ctl[] = {
    { REACTIVE, 20, 0, 0, 1, 0, 0, "today's messengers (must win)" },
    { FIXED_FG, 20, 0, 0, 0, 0, 0, "same design, each phone on its own clock (must win)" },
    { FIXED_FG, 20, 0, 0, 1, 0, 0, "same design, one clock for everybody (must not)" },
    { FIXED_ALL, 20, 20, 25, 1, 1, 0, "best design, random pairing (must find nothing)" },
    { REACTIVE, 20, 0, 0, 1, 1, 0, "today's, random pairing (must find nothing)" },
  };
  printf("%-52s %11s %11s\n", "", "7 days", "14 days");
  for (size_t i = 0; i < sizeof ctl / sizeof *ctl; i++)
    printf("%-52s %11s %11s\n", ctl[i].label, pm(run(&L, ctl[i], 7, seeds)), pm(run(&L, ctl[i], 14, seeds)));

  printf("\n## The ladder: what each piece of the design is worth.\n");
  Row rows[] = {
    { REACTIVE, 20, 0, 0, 1, 0, 0, NULL }, { FIXED, 20, 0, 0, 1, 0, 0, NULL }, { FIXED_FG, 20, 0, 0, 1, 0, 0, NULL },
    { FIXED_LINGER, 20, 20, 0, 1, 0, 0, NULL }, { FIXED_DECOY, 20, 20, 25, 1, 0, 0, NULL }, { FIXED_ALL, 20, 20, 25, 1, 0, 0, NULL },
  };
  printf("%-32s %11s %11s %11s %11s\n", "design", "1 day", "3 days", "7 days", "14 days");
  for (size_t i = 0; i < sizeof rows / sizeof *rows; i++)
    printf("%-32s %11s %11s %11s %11s\n", NAME[rows[i].p],
           pm(run(&L, rows[i], 1, seeds)), pm(run(&L, rows[i], 3, seeds)), pm(run(&L, rows[i], 7, seeds)), pm(run(&L, rows[i], 14, seeds)));
  Row floor = { FIXED_ALL, 20, 20, 25, 1, 1, 0, NULL };
  printf("%-32s %11s %11s %11s %11s\n", "floor: nothing there to find",
         pm(run(&L, floor, 1, seeds)), pm(run(&L, floor, 3, seeds)), pm(run(&L, floor, 7, seeds)), pm(run(&L, floor, 14, seeds)));
  printf("# The floor is above pure chance because the attacker keeps the best of ten attacks: that is its advantage,\n");
  printf("# and the honest line to read every row against.\n");

  printf("\n## The period: what it buys, what it costs. Design: schedule + linger + decoys + one read per wake-up.\n");
  printf("%-10s %13s %10s %12s %12s\n", "period", "14 days", "wakes/day", "worst wait", "battery/day");
  int periods[] = { 5, 10, 15, 20, 30, 60 };
  for (size_t i = 0; i < sizeof periods / sizeof *periods; i++) {
    Row r = { FIXED_ALL, periods[i], 20, 25, 1, 0, 0, NULL };
    double wakes = 1440.0 / periods[i];
    printf("%7d m %13s %10.0f %10d m %10.2f%%\n", periods[i], pm(run(&L, r, 14, seeds)), wakes, periods[i], battery_pct_day(wakes, KB_PER_WAKE, 1));
  }

  printf("\n## What a real iPhone does to it: the platform drops wake-ups. Design: the full one, period 20 m, 14 days.\n");
  printf("# Apple delivers one or two background wake-ups an hour across every application and guarantees none of them.\n");
  printf("%-28s %12s %12s %12s %14s\n", "wake-ups delivered", "attack", "floor", "mean wait", "wait 95th pct");
  double drops[] = { 0.0, 0.33, 0.67, 0.9 };
  for (size_t i = 0; i < sizeof drops / sizeof *drops; i++) {
    Row r = { FIXED_ALL, 20, 20, 25, 1, 0, drops[i], NULL }, f = { FIXED_ALL, 20, 20, 25, 1, 1, drops[i], NULL };
    Stat a = run(&L, r, 14, seeds); double w = last_wait, p95 = last_p95;
    Stat fl = run(&L, f, 14, seeds);
    char lab[32]; snprintf(lab, sizeof lab, "%.0f%% of them (%.1f/hour)", 100 * (1 - drops[i]), 3.0 * (1 - drops[i]));
    printf("%-28s %12s %12s %10.0f m %12.0f m\n", lab, pm(a), pm(fl), w, p95);
  }

  printf("\n## Why the round has to be the wake-up itself.\n");
  printf("# A round of %d s with a wake-up every 20 m means reading %d rounds at each wake-up not to miss a message:\n", 2, 600);
  printf("# %.0f MB a day instead of %.0f KB. The round and the wake-up are one clock, or the design does not fit a phone.\n",
         1440.0 * 30 * KB_PER_WAKE / 1024, 72 * KB_PER_WAKE);

  printf("\n## How many people have to be in the hall (period 20 m, 14 days, best design).\n");
  printf("%-8s %13s %13s %10s\n", "people", "attack", "floor", "chance");
  int sizes[] = { 32, 64, 128, 256, 512 };
  for (size_t i = 0; i < sizeof sizes / sizeof *sizes; i++) {
    Life s2 = L; s2.users = sizes[i];
    Row r = { FIXED_ALL, 20, 20, 25, 1, 0, 0, NULL };
    Row f2 = { FIXED_ALL, 20, 20, 25, 1, 1, 0, NULL };
    printf("%8d %13s %13s %9.2f%%\n", sizes[i], pm(run(&s2, r, 14, seeds)), pm(run(&s2, f2, 14, seeds)), 100.0 / (sizes[i] - 1));
  }
  free(obs); free(woke); free(bits); free(smeared);
  return 0;
}
