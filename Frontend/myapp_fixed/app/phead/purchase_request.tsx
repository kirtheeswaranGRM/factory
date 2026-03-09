import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable,
    RefreshControl, SafeAreaView, ScrollView, StatusBar, StyleSheet,
    Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { SERVER_URL } from '../../constants/ApiConfig';
import { fetchWithTimeout } from '../../utils/fetchTimeout';

interface LowStockMaterial {
    id: number;
    material_name: string;
    display_name: string;
    current_stock: number;
    unit: string;
    vendor_name?: string;
    vendor_price?: number;
}

interface PurchaseRequest {
    id: number;
    material_name: string;
    current_stock: number;
    requested_quantity: number;
    requested_by: string;
    vendor_price: number;
    vendor_name: string;
    status: string;
    created_at: string;
}

export default function PurchaseRequestScreen() {
    const router = useRouter();
    const [lowStockMaterials, setLowStockMaterials] = useState<LowStockMaterial[]>([]);
    const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    
    // Form States
    const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');
    const [requiredQuantity, setRequiredQuantity] = useState('');
    const [vendorPrice, setVendorPrice] = useState('');
    const [vendorName, setVendorName] = useState('');
    const [username, setUsername] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchData = async () => {
        try {
            const [lowStockRes, requestsRes, storedUser] = await Promise.all([
                fetchWithTimeout(`${SERVER_URL}/inventory/low-stock`),
                fetchWithTimeout(`${SERVER_URL}/purchase-requests`),
                AsyncStorage.getItem('username')
            ]);
            
            const lowStockJson = await lowStockRes.json();
            const requestsJson = await requestsRes.json();
            
            setLowStockMaterials(Array.isArray(lowStockJson) ? lowStockJson : []);
            setPurchaseRequests(Array.isArray(requestsJson) ? requestsJson : []);
            setUsername(storedUser || 'Unknown');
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

    const handleCreateRequest = async () => {
        if (!selectedMaterialId || !requiredQuantity || !vendorPrice || !vendorName) {
            Alert.alert("Error", "Please fill all fields.");
            return;
        }

        const selectedMat = lowStockMaterials.find(m => m.id.toString() === selectedMaterialId);
        if (!selectedMat) return;

        setSubmitting(true);
        try {
            const response = await fetchWithTimeout(`${SERVER_URL}/purchase-requests`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    material_id: selectedMat.id,
                    material_name: selectedMat.material_name,
                    current_stock: selectedMat.current_stock,
                    requested_quantity: parseFloat(requiredQuantity),
                    requested_by: username,
                    vendor_price: parseFloat(vendorPrice),
                    vendor_name: vendorName
                })
            });

            if (response.ok) {
                Alert.alert("Success", "Purchase request sent to Admin.");
                setModalVisible(false);
                setSelectedMaterialId('');
                setRequiredQuantity('');
                setVendorPrice('');
                setVendorName('');
                fetchData();
            } else {
                const err = await response.json();
                Alert.alert("Error", err.error || "Failed to create request");
            }
        } catch (error) {
            Alert.alert("Error", "Check network connection.");
        } finally {
            setSubmitting(false);
        }
    };

    const renderRequestItem = ({ item }: { item: PurchaseRequest }) => (
        <View style={styles.requestCard}>
            <View style={styles.requestHeader}>
                <Text style={styles.materialName}>{item.material_name}</Text>
                <View style={[styles.statusBadge, 
                    item.status === 'APPROVED_BY_ADMIN' ? styles.statusApproved : styles.statusPending
                ]}>
                    <Text style={styles.statusText}>{item.status.replace(/_/g, ' ')}</Text>
                </View>
            </View>
            <View style={styles.requestBody}>
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Current Stock:</Text>
                    <Text style={styles.infoValue}>{item.current_stock}</Text>
                </View>
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Requested:</Text>
                    <Text style={[styles.infoValue, { color: '#E11D48', fontWeight: 'bold' }]}>{item.requested_quantity}</Text>
                </View>
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Vendor:</Text>
                    <Text style={styles.infoValue}>{item.vendor_name}</Text>
                </View>
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Price:</Text>
                    <Text style={styles.infoValue}>₹{item.vendor_price}</Text>
                </View>
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>By:</Text>
                    <Text style={styles.infoValue}>{item.requested_by}</Text>
                </View>
                <Text style={styles.dateText}>{new Date(item.created_at).toLocaleDateString()}</Text>
            </View>
        </View>
    );

    const selectedMaterial = lowStockMaterials.find(m => m.id.toString() === selectedMaterialId);

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
            
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="chevron-back" size={24} color="#E11D48" />
                </TouchableOpacity>
                <View>
                    <Text style={styles.title}>Purchase Request</Text>
                    <Text style={styles.subtitle}>Material Procurement</Text>
                </View>
            </View>

            <View style={styles.actionArea}>
                <TouchableOpacity 
                    style={styles.createBtn}
                    onPress={() => setModalVisible(true)}
                >
                    <Ionicons name="add-circle" size={20} color="white" />
                    <Text style={styles.createBtnText}>Create Purchase Request</Text>
                </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
                <View style={styles.center}><ActivityIndicator size="large" color="#E11D48" /></View>
            ) : (
                <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Recent Requests</Text>
                    <FlatList
                        data={purchaseRequests}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={renderRequestItem}
                        contentContainerStyle={styles.listContainer}
                        refreshControl={
                            <RefreshControl 
                                refreshing={refreshing} 
                                onRefresh={() => { setRefreshing(true); fetchData(); }} 
                                tintColor="#E11D48" 
                            />
                        }
                        ListEmptyComponent={
                            <View style={styles.emptyState}>
                                <Ionicons name="document-text-outline" size={60} color="#1E293B" />
                                <Text style={styles.emptyText}>No recent purchase requests.</Text>
                            </View>
                        }
                    />
                </View>
            )}

            {/* Create Request Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>New Purchase Request</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Ionicons name="close" size={24} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalForm}>
                            <Text style={styles.label}>Select Material (Low Stock)</Text>
                            <View style={styles.pickerContainer}>
                                <Picker
                                    selectedValue={selectedMaterialId}
                                    onValueChange={(itemValue) => {
                                        setSelectedMaterialId(itemValue);
                                        const mat = lowStockMaterials.find(m => m.id.toString() === itemValue);
                                        if (mat) {
                                            setVendorName(mat.vendor_name || '');
                                            setVendorPrice(mat.vendor_price?.toString() || '');
                                        }
                                    }}
                                    style={styles.picker}
                                    dropdownIconColor="#E11D48"
                                >
                                    <Picker.Item label="Select a material..." value="" />
                                    {lowStockMaterials.map(mat => (
                                        <Picker.Item key={mat.id} label={mat.material_name} value={mat.id.toString()} />
                                    ))}
                                </Picker>
                            </View>

                            {selectedMaterial && (
                                <View style={styles.currentStockBox}>
                                    <Text style={styles.stockLabel}>Current Inventory:</Text>
                                    <Text style={styles.stockValue}>{selectedMaterial.current_stock} {selectedMaterial.unit || 'KG'}</Text>
                                </View>
                            )}

                            <Text style={styles.label}>Required Quantity</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter quantity needed"
                                placeholderTextColor="#94A3B8"
                                keyboardType="numeric"
                                value={requiredQuantity}
                                onChangeText={setRequiredQuantity}
                            />

                            <Text style={styles.label}>Vendor Name</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter vendor name"
                                placeholderTextColor="#94A3B8"
                                value={vendorName}
                                onChangeText={setVendorName}
                            />

                            <Text style={styles.label}>Vendor Price (₹)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter vendor price"
                                placeholderTextColor="#94A3B8"
                                keyboardType="numeric"
                                value={vendorPrice}
                                onChangeText={setVendorPrice}
                            />

                            <TouchableOpacity 
                                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                                onPress={handleCreateRequest}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="white" />
                                ) : (
                                    <>
                                        <Ionicons name="send" size={18} color="white" />
                                        <Text style={styles.submitBtnText}>Send Request</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F172A', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
    header: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#1E293B', borderBottomLeftRadius: 25, borderBottomRightRadius: 25 },
    backBtn: { marginRight: 15, padding: 8, backgroundColor: '#0F172A', borderRadius: 12 },
    title: { color: 'white', fontSize: 24, fontWeight: '900' },
    subtitle: { color: '#64748B', fontSize: 13, fontWeight: 'bold' },
    actionArea: { padding: 20 },
    createBtn: { backgroundColor: '#E11D48', flexDirection: 'row', padding: 16, borderRadius: 15, justifyContent: 'center', alignItems: 'center', gap: 10 },
    createBtnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    sectionTitle: { color: '#64748B', fontSize: 14, fontWeight: '900', paddingHorizontal: 20, marginBottom: 10, letterSpacing: 1 },
    listContainer: { paddingHorizontal: 20, paddingBottom: 30 },
    requestCard: { backgroundColor: '#1E293B', borderRadius: 20, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
    requestHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    materialName: { color: 'white', fontSize: 18, fontWeight: '800' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    statusPending: { backgroundColor: '#451a03', borderColor: '#d97706', borderWidth: 1 },
    statusApproved: { backgroundColor: '#064e3b', borderColor: '#10b981', borderWidth: 1 },
    statusText: { color: 'white', fontSize: 10, fontWeight: '900' },
    requestBody: { gap: 5 },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between' },
    infoLabel: { color: '#94A3B8', fontSize: 12 },
    infoValue: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    dateText: { color: '#475569', fontSize: 10, textAlign: 'right', marginTop: 5 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 50 },
    emptyText: { color: '#475569', marginTop: 15, fontWeight: 'bold' },
    
    // Modal Styles
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#0F172A', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, maxHeight: '80%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
    modalTitle: { color: 'white', fontSize: 20, fontWeight: 'bold' },
    modalForm: { flexGrow: 0 },
    label: { color: '#94A3B8', fontSize: 12, fontWeight: 'bold', marginBottom: 8, marginTop: 15 },
    pickerContainer: { backgroundColor: '#1E293B', borderRadius: 12, borderWidth: 1, borderColor: '#334155', overflow: 'hidden' },
    picker: { color: 'white', height: 50 },
    currentStockBox: { backgroundColor: '#0F172A', padding: 15, borderRadius: 12, marginTop: 10, borderWidth: 1, borderColor: '#E11D4833', flexDirection: 'row', justifyContent: 'space-between' },
    stockLabel: { color: '#64748B', fontSize: 12 },
    stockValue: { color: '#E11D48', fontWeight: '900', fontSize: 14 },
    input: { backgroundColor: '#1E293B', borderRadius: 12, padding: 15, color: 'white', fontSize: 16, borderWidth: 1, borderColor: '#334155' },
    submitBtn: { backgroundColor: '#E11D48', flexDirection: 'row', padding: 18, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginTop: 30, gap: 10 },
    submitBtnText: { color: 'white', fontWeight: 'bold', fontSize: 16 }
});
