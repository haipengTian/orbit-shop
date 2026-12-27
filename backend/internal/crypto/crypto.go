package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"math/big"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const cdkAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // avoids ambiguous 0/O/1/I

func deriveKey(masterKey string) []byte {
	sum := sha256.Sum256([]byte(masterKey))
	return sum[:]
}

func EncryptAESGCM(masterKey string, plaintext []byte) (string, error) {
	block, err := aes.NewCipher(deriveKey(masterKey))
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	ciphertext := gcm.Seal(nonce, nonce, plaintext, nil)
	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

func DecryptAESGCM(masterKey string, encoded string) ([]byte, error) {
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(deriveKey(masterKey))
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	if len(raw) < gcm.NonceSize() {
		return nil, errors.New("ciphertext too short")
	}
	nonce, ciphertext := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	return gcm.Open(nil, nonce, ciphertext, nil)
}

func HashPassword(password string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return "", err
	}
	return string(h), nil
}

func VerifyPassword(hash, password string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

func GenerateRandomHex(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func GenerateRandomToken(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func GenerateOrderNo(prefix string) string {
	suffix, err := GenerateRandomHex(4)
	if err != nil {
		suffix = fmt.Sprintf("%08d", time.Now().UnixNano()%100000000)
	}
	return fmt.Sprintf("%s-%s-%s", strings.ToUpper(prefix), time.Now().UTC().Format("20060102150405"), strings.ToUpper(suffix))
}

// GenerateCDK produces a high-entropy code like ORB-XXXX-XXXX-XXXX-XXXX (~100 bits entropy).
func GenerateCDK(prefix string) (string, error) {
	prefix = strings.ToUpper(strings.TrimSpace(prefix))
	if prefix == "" {
		prefix = "ORB"
	}
	maxIdx := big.NewInt(int64(len(cdkAlphabet)))
	parts := make([]string, 4)
	for g := 0; g < 4; g++ {
		var sb strings.Builder
		for i := 0; i < 5; i++ {
			n, err := rand.Int(rand.Reader, maxIdx)
			if err != nil {
				return "", err
			}
			sb.WriteByte(cdkAlphabet[n.Int64()])
		}
		parts[g] = sb.String()
	}
	return prefix + "-" + strings.Join(parts, "-"), nil
}

func SignOrderAccessToken(masterKey, orderNo string) string {
	mac := hmac.New(sha256.New, deriveKey(masterKey))
	mac.Write([]byte("order-access:" + orderNo))
	return hex.EncodeToString(mac.Sum(nil))
}

func VerifyOrderAccessToken(masterKey, orderNo, token string) bool {
	expected := SignOrderAccessToken(masterKey, orderNo)
	return hmac.Equal([]byte(expected), []byte(token))
}

func SignRedeemAccessToken(masterKey, clientOrderNo string) string {
	mac := hmac.New(sha256.New, deriveKey(masterKey))
	mac.Write([]byte("redeem-access:" + clientOrderNo))
	return hex.EncodeToString(mac.Sum(nil))
}

func VerifyRedeemAccessToken(masterKey, clientOrderNo, token string) bool {
	if strings.TrimSpace(token) == "" {
		return false
	}
	expected := SignRedeemAccessToken(masterKey, clientOrderNo)
	return hmac.Equal([]byte(expected), []byte(token))
}

const encFieldPrefix = "enc:v1:"

// EncryptField encrypts a non-empty string with AES-256-GCM and tags it with enc:v1:.
func EncryptField(masterKey, plaintext string) string {
	if strings.TrimSpace(plaintext) == "" || strings.HasPrefix(plaintext, encFieldPrefix) {
		return plaintext
	}
	enc, err := EncryptAESGCM(masterKey, []byte(plaintext))
	if err != nil {
		return plaintext
	}
	return encFieldPrefix + enc
}

// DecryptField transparently decrypts an enc:v1:-prefixed value (or returns legacy plaintext unchanged).
func DecryptField(masterKey, stored string) string {
	if !strings.HasPrefix(stored, encFieldPrefix) {
		return stored
	}
	plain, err := DecryptAESGCM(masterKey, strings.TrimPrefix(stored, encFieldPrefix))
	if err != nil {
		return ""
	}
	return string(plain)
}
