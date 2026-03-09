import * as SMS from 'expo-sms';
import { Alert } from 'react-native';
import { SERVER_URL as API_URL } from '../constants/ApiConfig';

export const RECIPIENTS = [
  '9025728998', // operator
  '7904242107', // production head
  '8608677441', // sales
  '7338974784', // admin
];

const NOTIFICATION_ROLES = ['OPERATOR', 'PRODUCTION HEAD', 'SALES', 'ADMIN'];

/**
 * Sends a production-related Push Notification (replaced SMS).
 * @param message The message body for the push notification.
 */
export async function sendProductionSms(message: string) {
  try {
    const response = await fetch(`${API_URL}/notifications/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        roles: NOTIFICATION_ROLES,
        title: 'Production Alert',
        body: message,
      }),
    });
    
    const data = await response.json();
    if (!data.success) {
      console.warn("Failed to send push notification via backend");
    } else {
      console.log(`Push notification sent to ${data.recipientsCount} devices`);
    }
  } catch (error) {
    console.error("Failed to send push notification:", error);
    // Fallback to SMS if push fails? User asked to automate using push.
    // For now, let's just log.
  }
}

/**
 * Sends a test Push Notification to the admin.
 */
export async function sendTestAdminSms() {
  const message = "hii admin from factory";
  
  try {
    const response = await fetch(`${API_URL}/notifications/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        roles: ['ADMIN'],
        title: 'Admin Test',
        body: message,
      }),
    });
    
    const data = await response.json();
    if (data.success) {
      Alert.alert("Success", "Test push notification sent.");
    }
  } catch (error) {
    console.error("Test Push failed:", error);
    Alert.alert("Error", "Could not send test push notification.");
  }
}