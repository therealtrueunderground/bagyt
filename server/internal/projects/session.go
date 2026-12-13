package projects

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var errSession = errors.New("valid device session required")

// The native transport uses a random 32-byte opaque bearer, never an account
// or device ID asserted by the client. No cookies, TLS offload or token issuance.
func resolveSession(r *http.Request, pool *pgxpool.Pool) (Actor, error) {
	values := r.Header.Values("Authorization")
	if r.TLS == nil || len(values) != 1 {
		return Actor{}, errSession
	}
	scheme, encoded, ok := strings.Cut(values[0], " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || len(encoded) != base64.RawURLEncoding.EncodedLen(32) {
		return Actor{}, errSession
	}
	token, err := base64.RawURLEncoding.Strict().DecodeString(encoded)
	if err != nil || len(token) != 32 {
		return Actor{}, errSession
	}
	hash := sha256.Sum256(token)
	return sessionActor(r, pool, hash)
}

func sessionActor(r *http.Request, pool *pgxpool.Pool, hash [sha256.Size]byte) (Actor, error) {
	a := Actor{session: &hash}
	err := pool.QueryRow(r.Context(), `
    SELECT account_id::text, device_id::text FROM bagyt.device_sessions
    WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>clock_timestamp()`, hash[:]).Scan(&a.Account, &a.Device)
	if errors.Is(err, pgx.ErrNoRows) {
		return Actor{}, errSession
	}
	if err != nil {
		return Actor{}, err
	}
	return a, nil
}

// Revalidate after the workspace lock, not only at HTTP admission. Lock the
// session against concurrent revocation and recheck its deadline before commit.
func (a Actor) checkSession(ctx context.Context, tx pgx.Tx) error {
	var ok bool
	err := tx.QueryRow(ctx, `
    SELECT TRUE FROM bagyt.device_sessions
    WHERE token_hash=$1 AND account_id=$2 AND device_id=$3 AND revoked_at IS NULL
      AND expires_at>clock_timestamp() FOR SHARE`, a.session[:], a.Account, a.Device).Scan(&ok)
	if errors.Is(err, pgx.ErrNoRows) {
		return errSession
	}
	return err
}
