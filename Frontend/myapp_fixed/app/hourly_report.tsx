import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { sendProductionSms } from '../services/smsService';

interface HourlyReportProps {
    visible: boolean;
    onClose: () => void;
    machineData: any;
    currentTotalCount: number;  
    lastReportCount: number;    
    intervalProduction: number;
    serverUrl: string;
    onSuccess: (newCount: number) => void; 
    operatorId: string | null;
    hourRange: string;
}

export default function HourlyReportModal({
    visible, onClose, machineData, currentTotalCount, lastReportCount, intervalProduction, serverUrl, onSuccess,
    operatorId, hourRange
}: HourlyReportProps) {

    const [frozenTotal, setFrozenTotal] = useState(0);
    const [frozenInterval, setFrozenInterval] = useState(0);
    
    const [chillerOk, setChillerOk] = useState(false);
    const [compressorOk, setCompressorOk] = useState(false);
    const [mouldOk, setMouldOk] = useState(false);
    const [machineOk, setMachineOk] = useState(false);
    const [remarks, setRemarks] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (visible) {
            setFrozenTotal(Number(currentTotalCount) || 0);
            setFrozenInterval(Number(intervalProduction) || 0);
        } else {
            // Reset fields for the next interval
            setChillerOk(false);
            setCompressorOk(false);
            setMouldOk(false);
            setMachineOk(false);
            setRemarks('');
        }
    }, [visible, currentTotalCount, intervalProduction]); 

    const handleSmsNotify = async () => {
        const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const machineName = machineData.machine_name || machineData.name || `Unit ${machineData.id}`;
        
        const message = `PRODUCTION CYCLE UPDATE:
Date: ${dateStr}
Time: ${hourRange}
Machine: ${machineName}
Current Total: ${frozenTotal}
This Cycle: ${frozenInterval}
Shift: ${machineData.shift || 'N/A'}
Status: Cycle Complete (Operator update)`;

        await sendProductionSms(message);
    };

    const handleUpdate = async () => {
        setIsSubmitting(true);
        
        const payload = {
            machine_id: machineData.id,
            machine_name: machineData.name,
            shift: machineData.shift,
            operator_id: operatorId,
            hour_range: hourRange,
            total_output: frozenTotal, 
            hourly_output: frozenInterval, 
            chiller_check: chillerOk,
            compressor_check: compressorOk,
            mould_check: mouldOk,
            machine_check: machineOk,
            remarks: remarks,
            timestamp: new Date().toISOString()
        };

        try {
            const response = await fetch(`${serverUrl}/hourly_logs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (response.ok) {
                Alert.alert("Success", "Successfully stored in hourly logs");
                onSuccess(frozenTotal); 
                onClose(); // Close the modal on success
            } else {
                Alert.alert("Error", "Could not save hourly report.");
            }
        } catch (error) {
            Alert.alert("Error", "Server connection failed.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal 
            visible={visible} 
            animationType="fade" 
            transparent 
            onRequestClose={() => {}} // Prevent back button dismissal
        >
            <View style={styles.overlay}>
                <View style={styles.container}>
                    <Text style={styles.headerText}>HOURLY PRODUCTION REPORT</Text>
                    
                    <View style={styles.timeInfoBox}>
                        <Text style={styles.dateLabel}>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                        <Text style={styles.hourRangeLabel}>{hourRange}</Text>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false}>
                        
                        <View style={styles.reportBox}>
                            <Text style={styles.label}>UNITS IN THIS HOUR</Text>
                            <Text style={styles.bigValue}>{frozenInterval}</Text>
                            <Text style={styles.subLabel}>Current Total Production: {frozenTotal}</Text>
                        </View>

                        <Text style={styles.sectionLabel}>MACHINE & EQUIPMENT CHECKS</Text>
                        <View style={styles.checkGrid}>
                            <CheckItem label="Chiller OK" val={chillerOk} set={setChillerOk} />
                            <CheckItem label="Compressor OK" val={compressorOk} set={setCompressorOk} />
                            <CheckItem label="Mould OK" val={mouldOk} set={setMouldOk} />
                            <CheckItem label="Machine OK" val={machineOk} set={setMachineOk} />
                        </View>

                        <Text style={styles.sectionLabel}>REMARKS</Text>
                        <TextInput 
                            style={styles.input} 
                            multiline 
                            value={remarks} 
                            onChangeText={setRemarks} 
                            placeholder="Add observations..." 
                            placeholderTextColor="#475569" 
                        />
                    </ScrollView>

                    <View style={styles.smsActionBox}>
                        <TouchableOpacity style={styles.smsBtn} onPress={handleSmsNotify}>
                            <Ionicons name="chatbox-ellipses" size={20} color="#3B82F6" />
                            <Text style={styles.smsBtnText}>OPEN SMS TO NOTIFY (OPERATOR/PHEAD/SALES/ADMIN)</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.btnRow}>
                        <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                            <Text style={styles.btnText}>DISCARD</Text>
                        </TouchableOpacity>
                        
                        <TouchableOpacity 
                            style={styles.submitBtn} 
                            onPress={handleUpdate}
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? (
                                <ActivityIndicator color="white" />
                            ) : (
                                <Text style={styles.btnText}>SUBMIT HOUR REPORT</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const CheckItem = ({ label, val, set }: any) => (
    <TouchableOpacity style={styles.checkItem} onPress={() => set(!val)}>
        <Ionicons 
            name={val ? "checkbox" : "square-outline"} 
            size={24} 
            color={val ? "#10B981" : "#94A3B8"} 
        />
        <Text style={[styles.checkText, { marginLeft: 8 }]}>{label}</Text>
    </TouchableOpacity>
);

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' },
    container: { backgroundColor: '#1E293B', width: '90%', borderRadius: 20, padding: 20, maxHeight: '80%' },
    headerText: { color: '#3B82F6', fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
    timeInfoBox: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 15, marginBottom: 20 },
    dateLabel: { color: '#94A3B8', fontSize: 14, fontWeight: 'bold' },
    hourRangeLabel: { color: 'white', backgroundColor: '#334155', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 5, fontSize: 14, fontWeight: 'bold' },
    reportBox: { backgroundColor: '#0F172A', padding: 20, borderRadius: 15, alignItems: 'center', borderWidth: 2, borderColor: '#10B981', marginBottom: 20 },
    label: { color: '#10B981', fontSize: 12, fontWeight: 'bold' },
    bigValue: { color: 'white', fontSize: 42, fontWeight: 'bold', marginVertical: 5 },
    subLabel: { color: '#64748B', fontSize: 10 },
    sectionLabel: { color: '#94A3B8', fontSize: 12, fontWeight: 'bold', marginBottom: 10, marginTop: 10 },
    input: { backgroundColor: '#0F172A', color: 'white', padding: 12, borderRadius: 10, height: 60, textAlignVertical: 'top' },
    checkGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    checkItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0F172A', padding: 10, borderRadius: 10, width: '48%', marginBottom: 10 },
    checkText: { color: '#94A3B8', fontSize: 12, flex: 1 },
    btnRow: { flexDirection: 'row', marginTop: 15 },
    smsActionBox: { marginBottom: 10, marginTop: 15 },
    smsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F172A', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#3B82F6', gap: 10 },
    smsBtnText: { color: '#3B82F6', fontSize: 10, fontWeight: 'bold' },
    cancelBtn: { flex: 1, padding: 15, alignItems: 'center', backgroundColor: '#334155', borderRadius: 10, marginRight: 5 },
    submitBtn: { flex: 2, padding: 15, alignItems: 'center', backgroundColor: '#3B82F6', borderRadius: 10, marginLeft: 5 },
    btnText: { color: 'white', fontWeight: 'bold' }
});