import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, SafeAreaView, Linking,
  StatusBar, StyleSheet, Text, TouchableOpacity, View, RefreshControl
} from 'react-native';
import { SERVER_URL } from '../constants/ApiConfig';
import AccountsFooter from './AccountsFooter';

interface PurchaseOrder {
  id: number;
  material_name: string;
  vendor_name: string;
  price: number;
  purchased_quantity: number;
  status: string;
  created_at: string;
}

export default function PurchaseHistory() {
  const router = useRouter();
  const [history, setHistory] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const response = await fetch(`${SERVER_URL}/purchase-orders/history`);
      const data = await response.json();
      setHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Fetch Error:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleDownloadPDF = (id: number) => {
    const downloadUrl = `${SERVER_URL}/purchase/orders/${id}/pdf?isAdmin=true`;
    Linking.openURL(downloadUrl).catch(() => {
      console.error("Could not open download link.");
    });
  };

  const renderOrderRow = ({ item }: { item: PurchaseOrder }) => {
    const isApproved = item.status === 'APPROVED_BY_ADMIN';
    
    return (
      <View style={styles.orderRow}>
        <View style={{ flex: 2 }}>
          <Text style={styles.materialText}>{item.material_name}</Text>
          <Text style={styles.vendorText}>Vendor: {item.vendor_name}</Text>
          <Text style={styles.dateText}>{new Date(item.created_at).toLocaleDateString()}</Text>
        </View>
        <View style={{ flex: 1.5, alignItems: 'flex-end' }}>
          <Text style={styles.priceText}>₹{item.price}</Text>
          <View style={[styles.statusBadge, isApproved ? styles.statusApproved : styles.statusPending]}>
            <Text style={styles.statusText}>{isApproved ? 'COMPLETED' : item.status.replace(/_/g, ' ')}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.pdfBtn} onPress={() => handleDownloadPDF(item.id)}>
          <Ionicons name="document-outline" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      <View style={styles.header}>
        <Text style={styles.title}>PURCHASE HISTORY</Text>
        <Text style={styles.subtitle}>Historical Procurement Records</Text>
      </View>

      <View style={styles.content}>
        {loading && !refreshing ? (
          <ActivityIndicator size="large" color="#10B981" />
        ) : (
          <FlatList
            data={history}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderOrderRow}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="archive-outline" size={60} color="#1E293B" />
                <Text style={styles.emptyText}>No purchase history found.</Text>
              </View>
            }
          />
        )}
      </View>

      <AccountsFooter />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  header: { padding: 20, marginTop: 20 },
  title: { color: 'white', fontSize: 22, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 12, fontWeight: 'bold' },
  content: { flex: 1, paddingHorizontal: 15 },
  listContent: { paddingBottom: 20 },
  orderRow: { backgroundColor: '#1E293B', borderRadius: 15, padding: 15, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  materialText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  vendorText: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  dateText: { color: '#475569', fontSize: 10, marginTop: 4 },
  priceText: { color: '#10B981', fontSize: 16, fontWeight: '900' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, marginTop: 6 },
  statusPending: { backgroundColor: '#451a03' },
  statusApproved: { backgroundColor: '#064e3b' },
  statusText: { color: 'white', fontSize: 8, fontWeight: 'bold' },
  pdfBtn: { backgroundColor: '#334155', padding: 10, borderRadius: 10, marginLeft: 15 },
  emptyContainer: { alignItems: 'center', marginTop: 100 },
  emptyText: { color: '#475569', fontWeight: 'bold', marginTop: 10 }
});
