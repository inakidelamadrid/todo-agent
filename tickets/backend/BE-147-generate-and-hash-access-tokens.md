# BE-147: Generate, recognise and hash an access token (pure)

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-135, BE-153, BE-155, FE-070, FE-071
- **Public endpoint?** no
- **Review size:** ~60 lines, 1 file plus tests, ~8 min

## Goal

Small functions create an access token, tell it apart from a Clerk token, and turn it into the hash we store.

## Why this ticket exists

These few lines carry the security of the whole feature, so they are reviewed alone.

## Read first

- `api/app/principal.py`: pure rules that return values and never raise.
- **Why a plain hash is enough:** passwords need a slow hash because people choose guessable ones. This token is 256 random bits, so guessing is hopeless and SHA-256 is safe and fast. If the database leaks, the hashes can't be used to log in.

## Packages

None new. `secrets` and `hashlib` are in the standard library.

## Details

**`api/app/access_tokens/__init__.py`**, **`api/app/access_tokens/tokens.py`** (new):

```python
TOKEN_PREFIX = "tda_"

class Scope(StrEnum):
    INBOX_WRITE = "inbox:write"

@dataclass(frozen=True)
class NewToken:
    secret: str = field(repr=False)   # shown once, never stored
    token_hash: str
    last_four: str

def new_token(random: Callable[[int], str] = secrets.token_urlsafe) -> NewToken   # prefix + random(32)
def looks_like_access_token(value: str) -> bool     # the prefix and a sensible length
def hash_token(secret: str) -> str                  # SHA-256, hexadecimal

@dataclass(frozen=True)
class TokenFacts:
    expires_at: datetime
    revoked_at: datetime | None

def is_active(facts: TokenFacts, now: datetime) -> bool   # expires exactly at expires_at
```

## Steps

1. `new_token` and `hash_token`.
2. `looks_like_access_token` and `is_active`.

## Tests

`api/tests/test_access_tokens.py`

- `test_token_has_the_prefix_and_256_random_bits`
- `test_two_tokens_differ`
- `test_repr_never_shows_the_secret`
- `test_a_clerk_token_is_not_an_access_token`: a JWT starts with `eyJ`.
- `test_token_is_inactive_at_its_expiry_and_when_revoked`

## Acceptance criteria

- [ ] The secret never appears in a `repr`
- [ ] No database, HTTP or settings import
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`.

## Review guide

1. `new_token`: `secrets`, never `random`.
2. What could end up in a log?

## Out of scope

- Storing → [BE-148-create-access-tokens-table](BE-148-create-access-tokens-table.md).

## Notes / log
