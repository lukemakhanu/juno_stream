package user

import "golang.org/x/crypto/bcrypt"

const minPasswordLen = 8

// Password is a bcrypt-hashed password value object.
type Password struct {
	hash string
}

func NewPassword(raw string) (Password, error) {
	if len(raw) < minPasswordLen {
		return Password{}, ErrPasswordTooShort
	}
	b, err := bcrypt.GenerateFromPassword([]byte(raw), bcrypt.DefaultCost)
	if err != nil {
		return Password{}, err
	}
	return Password{hash: string(b)}, nil
}

// PasswordFromHash reconstitutes a Password from a stored bcrypt hash.
func PasswordFromHash(hash string) Password {
	return Password{hash: hash}
}

func (p Password) Compare(raw string) error {
	if err := bcrypt.CompareHashAndPassword([]byte(p.hash), []byte(raw)); err != nil {
		return ErrInvalidCredentials
	}
	return nil
}

func (p Password) Hash() string { return p.hash }
