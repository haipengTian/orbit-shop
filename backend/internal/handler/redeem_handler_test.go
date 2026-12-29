package handler

import "testing"

func TestSanitizeGuestRedeemError(t *testing.T) {
	maskedCases := []struct {
		code string
		msg  string
	}{
		{"NO_ELIGIBLE_UPSTREAM", "双上游当前均无法满足充值：Orbitcard（可用余额 $5.35 不足，需约 $90.15）；ZovoCard（可消费余额 $5.35 不足）"},
		{"CARD_ALLOCATION_FAILED", "ZovoCard #88 余额不足（当前 $5.00，需 $16.50），自动补充 $11.50 失败"},
		{"", "卡片 #21228157 余额不足（当前 $3.00，需 $16.00）且未开启自动补差充值"},
		{"", "上游 Orbitcard API 尚未配置，请联系管理员在服务端配置密钥"},
		{"30002", "平台服务费余额不足，请联系客服处理"},
	}
	for _, tc := range maskedCases {
		got := sanitizeGuestRedeemError(tc.code, tc.msg)
		if got != guestChannelReplenishMsg {
			t.Fatalf("expected sanitized guest message for (%q, %q), got %q", tc.code, tc.msg, got)
		}
	}

	// User-actionable errors should remain clear and helpful
	passthrough := []string{
		"卡密不存在，请检查是否输入有误",
		"Session JSON 缺少 accessToken，请从 chatgpt.com/api/auth/session 完整复制",
		"账号预检未通过：该账号已存在有效订阅（卡密已释放）",
	}
	for _, msg := range passthrough {
		if got := sanitizeGuestRedeemError("", msg); got != msg {
			t.Fatalf("expected passthrough %q, got %q", msg, got)
		}
	}
}
