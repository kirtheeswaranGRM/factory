import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { 
  SafeAreaView, 
  StatusBar, 
  StyleSheet, 
  Text, 
  View, 
  FlatList, 
  ActivityIndicator, 
  RefreshControl,
  TouchableOpacity,
  Modal,
  ScrollView
} from 'react-native';
import { SERVER_URL } from '../../constants/ApiConfig';
import SalesFooter from '../../components/SalesFooter';

export default function SalesApprovals() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal State
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [invoiceItems, setInvoiceItems] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [fetchingItems, setFetchingItems] = useState(false);

  const fetchInvoices = async () => {
    try {
      const response = await fetch(`${SERVER_URL}/sales/invoices`);
      if (response.ok) {
        const data = await response.json();
        setInvoices(data);
      }
    } catch (error) {
      console.error("Fetch Approvals Error:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchInvoiceItems = async (id: number) => {
    setFetchingItems(true);
    try {
      const response = await fetch(`${SERVER_URL}/sales/invoices/${id}/items`);
      if (response.ok) {
        const data = await response.json();
        setInvoiceItems(data);
      }
    } catch (error) {
      console.error("Error fetching invoice items:", error);
    } finally {
      setFetchingItems(false);
    }
  };

  const handleCardPress = (invoice: any) => {
    setSelectedInvoice(invoice);
    setModalVisible(true);
    fetchInvoiceItems(invoice.id);
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchInvoices();
  };

  const renderApprovalItem = ({ item }: { item: any }) => {
    const isApproved = item.approval_status === 'approved';
    const isRejected = item.approval_status === 'rejected';
    const isPending = !item.approval_status || item.approval_status === 'pending';

    return (
      <TouchableOpacity style={styles.card} onPress={() => handleCardPress(item)}>
        <View style={styles.cardHeader}>
          <Text style={styles.invoiceNum}>INV #{item.id}</Text>
          <View style={[
            styles.statusBadge,
            isApproved && styles.approvedBadge,
            isRejected && styles.rejectedBadge,
            isPending && styles.pendingBadge
          ]}>
            <Text style={[
              styles.statusText,
              isApproved && styles.approvedText,
              isRejected && styles.rejectedText,
              isPending && styles.pendingText
            ]}>
              {item.approval_status ? item.approval_status.toUpperCase() : 'PENDING'}
            </Text>
          </View>
        </View>
        <Text style={styles.customerName}>{item.customer_name}</Text>
        <View style={styles.cardFooter}>
          <Text style={styles.amount}>₹{parseFloat(item.total_amount).toFixed(2)}</Text>
          <Text style={styles.dateText}>{new Date(item.invoice_date).toLocaleDateString('en-GB')}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      <View style={styles.header}>
        <Text style={styles.title}>STATUS</Text>
        <Text style={styles.subtitle}>Invoice Approval Tracker</Text>
      </View>

      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color="#10B981" />
        ) : (
          <FlatList
            data={invoices}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderApprovalItem}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="document-text-outline" size={48} color="#334155" />
                <Text style={styles.emptyText}>No invoices tracked yet.</Text>
              </View>
            }
          />
        )}
      </View>

      {/* DETAIL MODAL */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Invoice Details</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>

            {selectedInvoice && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalInfoSection}>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>INVOICE NO:</Text>
                    <Text style={styles.infoValue}>#{selectedInvoice.id}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>CUSTOMER:</Text>
                    <Text style={styles.infoValue}>{selectedInvoice.customer_name}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>CATEGORY:</Text>
                    <Text style={styles.infoValue}>{selectedInvoice.category}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>DATE:</Text>
                    <Text style={styles.infoValue}>{new Date(selectedInvoice.invoice_date).toLocaleDateString('en-GB')}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>STATUS:</Text>
                    <Text style={[styles.infoValue, { color: selectedInvoice.approval_status === 'approved' ? '#10B981' : '#F59E0B' }]}>
                      {(selectedInvoice.approval_status || 'pending').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={styles.itemsTitle}>ORDERED PRODUCTS</Text>
                
                {fetchingItems ? (
                  <ActivityIndicator color="#10B981" style={{ marginVertical: 20 }} />
                ) : (
                  <View style={styles.itemsContainer}>
                    <View style={styles.tableHeader}>
                      <Text style={[styles.tableHeadCell, { flex: 2 }]}>Product</Text>
                      <Text style={[styles.tableHeadCell, { flex: 0.8, textAlign: 'center' }]}>Qty</Text>
                      <Text style={[styles.tableHeadCell, { flex: 1.2, textAlign: 'right' }]}>Amount</Text>
                    </View>
                    {invoiceItems.map((item, index) => (
                      <View key={index} style={styles.tableRow}>
                        <Text style={[styles.tableCell, { flex: 2 }]}>{item.product_name}</Text>
                        <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'center' }]}>{item.quantity}</Text>
                        <Text style={[styles.tableCell, { flex: 1.2, textAlign: 'right', fontWeight: 'bold' }]}>₹{parseFloat(item.line_total).toFixed(2)}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.modalFooter}>
                  <Text style={styles.grandTotalLabel}>GRAND TOTAL</Text>
                  <Text style={styles.grandTotalValue}>₹{parseFloat(selectedInvoice.total_amount).toFixed(2)}</Text>
                </View>

                <TouchableOpacity 
                  style={styles.closeBtn} 
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.closeBtnText}>CLOSE</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <SalesFooter />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  header: { padding: 20, marginTop: 20 },
  title: { color: 'white', fontSize: 28, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 12, fontWeight: 'bold' },
  content: { flex: 1 },
  list: { padding: 20 },
  card: { backgroundColor: '#1E293B', padding: 20, borderRadius: 20, marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  invoiceNum: { color: '#10B981', fontSize: 12, fontWeight: '900' },
  customerName: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#334155' },
  amount: { color: '#fff', fontSize: 16, fontWeight: '900' },
  dateText: { color: '#64748B', fontSize: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: '900' },
  approvedBadge: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)' },
  approvedText: { color: '#10B981' },
  rejectedBadge: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.3)' },
  rejectedText: { color: '#EF4444' },
  pendingBadge: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)' },
  pendingText: { color: '#F59E0B' },
  emptyContainer: { alignItems: 'center', marginTop: 100 },
  emptyText: { color: '#64748B', marginTop: 10 },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#1E293B', width: '100%', borderRadius: 25, padding: 25, maxHeight: '90%', borderWidth: 1, borderColor: '#334155' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  modalInfoSection: { backgroundColor: '#0F172A', padding: 15, borderRadius: 15, marginBottom: 20 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  infoLabel: { color: '#64748B', fontSize: 10, fontWeight: '900' },
  infoValue: { color: '#F1F5F9', fontSize: 12, fontWeight: 'bold' },
  itemsTitle: { color: '#10B981', fontSize: 14, fontWeight: '900', marginBottom: 10, letterSpacing: 1 },
  itemsContainer: { backgroundColor: '#0F172A', borderRadius: 15, padding: 10 },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#334155', paddingBottom: 8, marginBottom: 8 },
  tableHeadCell: { color: '#64748B', fontSize: 10, fontWeight: '900' },
  tableRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#1E293B' },
  tableCell: { color: '#F1F5F9', fontSize: 11 },
  modalFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#334155' },
  grandTotalLabel: { color: '#fff', fontSize: 14, fontWeight: '900' },
  grandTotalValue: { color: '#10B981', fontSize: 22, fontWeight: '900' },
  closeBtn: { backgroundColor: '#3B82F6', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 25 },
  closeBtnText: { color: '#fff', fontWeight: '900', fontSize: 14 },
});
