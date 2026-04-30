const { formatPhoneNumber } = require('@/utils/formatPhoneNumber');
const { sms } = require('@/config/var');

/**
 * Send OTP via SMS using SMS Country API
 * @param {string} phoneNumber - Phone number (will be formatted automatically)
 * @param {string} otp - 6-digit OTP code
 * @param {string|null} drNotifyUrl - Optional delivery report notify URL
 * @returns {Promise<Object>} API response
 */
exports.sendOTP = async (phoneNumber, otp, drNotifyUrl = null) => {
  if (!phoneNumber || !otp) {
    return { success: false, message: 'Invalid parameters' };
  }

  const response = await fetch(sms.apiUrl.replace(/\/$/, ''), {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sms.username}:${sms.password}`).toString('base64')}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      Text: sms.otpTemplate.replace('{OTP}', otp),
      Number: formatPhoneNumber(phoneNumber),
      SenderId: sms.senderId,
      Tool: 'API',
      ...(drNotifyUrl && { DRNotifyUrl: drNotifyUrl, DRNotifyHttpMethod: 'POST' }),
    }),
  }).catch((err) => null);

  const responseText = response ? await response.text().catch(() => '') : '';
  const responseData = responseText && (responseText.startsWith('{') || responseText.startsWith('['))
    ? await Promise.resolve().then(() => JSON.parse(responseText)).catch(() => ({ message: responseText }))
    : responseText ? { message: responseText } : {};

  if (!response || !response.ok) {
    const errorMessage = responseData.message || responseData.error
                        || responseData.Message || responseData.Error
                        || responseText || 'SMS service unavailable';

    return { success: false, message: errorMessage };
  }

  return { success: true, data: responseData, message: 'OTP sent successfully' };
};
