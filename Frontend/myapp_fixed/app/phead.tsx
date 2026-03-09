import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  SafeAreaView, StatusBar,
  StyleSheet, Text, TouchableOpacity, View, Modal
} from 'react-native';

// Import your central API config
import { SERVER_URL } from '../constants/ApiConfig';
import { sendTestAdminSms } from '../services/smsService';

export default function PHeadDashboard() {
  const router = useRouter();
  const [pendingCount, setPendingCount] = useState(0);
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [showLowStockModal, setShowLowStockModal] = useState(false);

  const fetchData = async () => {
    try {
      // 1. Fetch Pending Approvals
      const response = await fetch(`${SERVER_URL}/head/pending_reports`);
      if (response.ok) {
        const data = await response.json();
        setPendingCount(Array.isArray(data) ? data.length : 0);
      }

      // 2. Fetch Low Stock Materials
      const stockRes = await fetch(`${SERVER_URL}/inventory/low-stock`);
      if (stockRes.ok) {
        const stockData = await stockRes.json();
        const lowItems = Array.isArray(stockData) ? stockData : [];
        setLowStockItems(lowItems);
        if (lowItems.length > 0) {
          setShowLowStockModal(true);
        }
      }
    } catch (error) {
      console.log(`Sync Error: Is server running at ${SERVER_URL}?`);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>PROD-HEAD</Text>
          <Text style={styles.subtitle}>Management Console</Text>
        </View>
        <TouchableOpacity style={styles.logout} onPress={() => router.replace('/')}>
          <Ionicons name="log-out-outline" size={24} color="#EF4444" />
        </TouchableOpacity>
      </View>

      {/* Low Stock Alert Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showLowStockModal}
        onRequestClose={() => setShowLowStockModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Ionicons name="warning" size={40} color="#EF4444" />
              <Text style={styles.modalTitle}>LOW STOCK ALERT</Text>
            </View>
            
            <Text style={styles.modalDesc}>The following materials are below the threshold (50 KG). Please make a purchase request immediately.</Text>
            
            <View style={styles.stockList}>
              {lowStockItems.map((item, index) => (
                <View key={index} style={styles.stockItem}>
                  <Text style={styles.stockItemName}>{item.material_name}</Text>
                  <Text style={styles.stockItemQty}>{item.current_stock} KG</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity 
              style={styles.makePurchaseBtn}
              onPress={() => {
                setShowLowStockModal(false);
                router.push('/phead/purchase_request');
              }}
            >
              <Text style={styles.makePurchaseText}>MAKE PURCHASE REQUEST</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.closeBtn}
              onPress={() => setShowLowStockModal(false)}
            >
              <Text style={styles.closeBtnText}>CLOSE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={styles.grid}>
        {/* 1. ATTENDANCE */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#3B82F6' }]} 
          onPress={() => router.push('/phead/attendance')}
        >
          <Ionicons name="people" size={40} color="#3B82F6" />
          <Text style={styles.cardLabel}>ATTENDANCE</Text>
        </TouchableOpacity>

        {/* 2. REPORTS */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#8B5CF6' }]} 
          onPress={() => router.push('/phead/reports')}
        >
          <Ionicons name="document-text" size={40} color="#8B5CF6" />
          <Text style={styles.cardLabel}>REPORTS</Text>
        </TouchableOpacity>

        {/* 3. MONITORING */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#10B981' }]} 
          onPress={() => router.push('/phead/monitoring')}
        >
          <Ionicons name="speedometer" size={40} color="#10B981" />
          <Text style={styles.cardLabel}>MONITORING</Text>
        </TouchableOpacity>

        {/* 4. APPROVALS with Badge */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#F59E0B' }]} 
          onPress={() => router.push('/phead/approvals')}
        >
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{pendingCount}</Text>
          </View>
          <Ionicons name="checkmark-done-circle" size={40} color="#F59E0B" />
          <Text style={styles.cardLabel}>APPROVALS</Text>
        </TouchableOpacity>

        {/* 5. INVENTORY */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#0EA5E9' }]} 
          onPress={() => router.push('/phead/inventory')}
        >
          <Ionicons name="cube" size={40} color="#0EA5E9" />
          <Text style={styles.cardLabel}>INVENTORY</Text>
        </TouchableOpacity>

        {/* 6. PURCHASE REQUEST */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#E11D48' }]} 
          onPress={() => router.push('/phead/purchase_request')}
        >
          <Ionicons name="cart" size={40} color="#E11D48" />
          <Text style={styles.cardLabel}>PURCHASE REQUEST</Text>
        </TouchableOpacity>

        {/* 7. TEST SMS */}
        <TouchableOpacity 
          style={[styles.card, { borderColor: '#10B981', backgroundColor: 'rgba(16, 185, 129, 0.1)' }]} 
          onPress={() => sendTestAdminSms()}
        >
          <Ionicons name="chatbox-ellipses" size={40} color="#10B981" />
          <Text style={styles.cardLabel}>TEST ADMIN SMS</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Connected to: {SERVER_URL}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 30, marginBottom: 40 },
  title: { color: 'white', fontSize: 32, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 14, fontWeight: 'bold' },
  logout: { backgroundColor: '#1E293B', padding: 12, borderRadius: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { backgroundColor: '#1E293B', width: '47%', height: 150, borderRadius: 25, justifyContent: 'center', alignItems: 'center', marginBottom: 20, borderWidth: 2, position: 'relative' },
  cardLabel: { color: 'white', fontSize: 12, fontWeight: 'bold', marginTop: 15 },
  badge: { position: 'absolute', top: 15, right: 15, backgroundColor: '#EF4444', borderRadius: 12, minWidth: 24, height: 24, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5, zIndex: 10 },
  badgeText: { color: 'white', fontSize: 12, fontWeight: '900' },
  footer: { marginTop: 'auto', alignItems: 'center' },
  footerText: { color: '#334155', fontSize: 10, fontWeight: 'bold' },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#1E293B', borderRadius: 25, padding: 25, width: '100%', borderWidth: 2, borderColor: '#EF4444' },
  modalHeader: { alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: 'white', fontSize: 24, fontWeight: '900', marginTop: 10 },
  modalDesc: { color: '#94A3B8', fontSize: 14, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  stockList: { backgroundColor: '#0F172A', borderRadius: 15, padding: 15, marginBottom: 25 },
  stockItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#1E293B' },
  stockItemName: { color: 'white', fontWeight: 'bold' },
  stockItemQty: { color: '#EF4444', fontWeight: '900' },
  makePurchaseBtn: { backgroundColor: '#E11D48', padding: 18, borderRadius: 15, alignItems: 'center', marginBottom: 12 },
  makePurchaseText: { color: 'white', fontWeight: '900', fontSize: 16 },
  closeBtn: { padding: 15, alignItems: 'center' },
  closeBtnText: { color: '#64748B', fontWeight: 'bold' }
});