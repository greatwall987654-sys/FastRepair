import React, { useState, useEffect } from 'react';
import { ParkingSpot, Origin, Destination, CarColor, HistoryEntry } from './types';
import { TOTAL_SPOTS, CAR_MODELS } from './constants';
import { Modal } from './components/Modal';
import { ParkingSpotCard } from './components/ParkingSpotCard';
import { Button } from './components/Button';
import { Car, Clock, Database, RefreshCw, Download, FileText, Trash2, Pencil, Plus, X, Loader2, Search } from 'lucide-react';
import { supabase } from './supabaseClient';
import * as XLSX from 'xlsx';

const App: React.FC = () => {
  // --- State Management ---
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectedSpotId, setSelectedSpotId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Form State
  const [vin, setVin] = useState('');
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [observations, setObservations] = useState('');
  const [carModel, setCarModel] = useState('');
  const [carColor, setCarColor] = useState<CarColor | ''>('');
  
  // Missing Parts State (Array for dynamic inputs)
  const [missingPartsList, setMissingPartsList] = useState<string[]>(['']);

  const [viewMode, setViewMode] = useState<'register' | 'details' | 'edit'>('register');

  // Helper: Map DB snake_case to App camelCase
  const mapDbToSpot = (dbRecord: any): ParkingSpot => ({
    id: dbRecord.id,
    isOccupied: dbRecord.is_occupied,
    vin: dbRecord.vin || '',
    origin: dbRecord.origin as Origin,
    destination: dbRecord.destination as Destination,
    entryTime: dbRecord.entry_time,
    observations: dbRecord.observations || '',
    carModel: dbRecord.car_model || '',
    carColor: dbRecord.car_color || '',
    missingParts: dbRecord.missing_parts || ''
  });

  const mapDbToHistory = (dbRecord: any): HistoryEntry => ({
    id: dbRecord.spot_id, // History table tracks original spot_id
    vin: dbRecord.vin || '',
    origin: dbRecord.origin as Origin,
    destination: dbRecord.destination as Destination,
    entryTime: dbRecord.entry_time,
    exitTime: dbRecord.exit_time,
    observations: dbRecord.observations || '',
    carModel: dbRecord.car_model || '',
    carColor: dbRecord.car_color || '',
    missingParts: dbRecord.missing_parts || ''
  });

  // Load Data from Supabase
  const fetchData = async () => {
    setLoading(true);
    try {
        // 1. Fetch Spots
        const { data: spotsData, error: spotsError } = await supabase
            .from('parking_spots')
            .select('*')
            .order('id');
        
        if (spotsError) throw spotsError;

        // Merge DB data with default 15 spots structure
        const initialSpots: ParkingSpot[] = Array.from({ length: TOTAL_SPOTS }, (_, i) => ({
            id: i + 1,
            isOccupied: false,
            vin: '',
            origin: null,
            destination: null,
            entryTime: null,
            observations: '',
            carModel: '',
            carColor: '',
            missingParts: ''
        }));

        const mergedSpots = initialSpots.map(defaultSpot => {
            const dbSpot = spotsData?.find(s => s.id === defaultSpot.id);
            return dbSpot ? mapDbToSpot(dbSpot) : defaultSpot;
        });

        setSpots(mergedSpots);

        // 2. Fetch History
        const { data: historyData, error: historyError } = await supabase
            .from('parking_history')
            .select('*')
            .order('exit_time', { ascending: false });

        if (historyError) throw historyError;
        
        setHistory(historyData ? historyData.map(mapDbToHistory) : []);

    } catch (error) {
        console.error('Error fetching data:', error);
        // Silent error for UX
    } finally {
        setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- Handlers ---

  const handleSpotClick = (spot: ParkingSpot) => {
    setSelectedSpotId(spot.id);
    if (spot.isOccupied) {
      setViewMode('details');
    } else {
      setViewMode('register');
      resetForm();
    }
  };

  const handleClearSpot = async (e: React.MouseEvent | null, id: number) => {
    if (e) e.stopPropagation();
    
    const spotToClear = spots.find(s => s.id === id);
    if (!spotToClear) return;

    if (window.confirm(`Confirm removing vehicle ${spotToClear.vin} from Spot #${id}?`)) {
        setLoading(true);
        try {
            // 1. Add to History Table
            const historyPayload = {
                spot_id: spotToClear.id,
                vin: spotToClear.vin || null,
                origin: spotToClear.origin || null,
                destination: spotToClear.destination || null,
                entry_time: spotToClear.entryTime || null,
                exit_time: Date.now(),
                observations: spotToClear.observations || null,
                car_model: spotToClear.carModel || null,
                car_color: spotToClear.carColor || null,
                missing_parts: spotToClear.missingParts || null
            };
            
            const { error: histError } = await supabase.from('parking_history').insert(historyPayload);
            
            if (histError) {
                console.error("History Insert Error:", histError);
                throw new Error(`Failed to archive to history: ${histError.message}`);
            }

            // 2. Clear Spot in DB
            const emptySpotPayload = {
                id: id,
                is_occupied: false,
                vin: null,
                origin: null,
                destination: null,
                entry_time: null,
                observations: null,
                car_model: null,
                car_color: null,
                missing_parts: null
            };

            const { error: spotError } = await supabase
                .from('parking_spots')
                .upsert(emptySpotPayload);
            
            if (spotError) {
                 throw new Error(`Failed to clear spot: ${spotError.message}`);
            }

            // 3. Update Local State
            await fetchData(); 
            setSelectedSpotId(null);

        } catch (err: any) {
            console.error(err);
            alert(`Error: ${err.message || "Failed to deallocate spot"}`);
        } finally {
            setLoading(false);
        }
    }
  };

  const handleEditClick = () => {
    const spot = getSelectedSpot();
    if (spot) {
        setVin(spot.vin);
        setOrigin(spot.origin);
        setDestination(spot.destination);
        setObservations(spot.observations || '');
        setCarModel(spot.carModel || '');
        setCarColor((spot.carColor as CarColor) || '');
        
        // Parse missing parts string back to array
        const parts = spot.missingParts ? spot.missingParts.split(';') : [''];
        setMissingPartsList(parts.length > 0 ? parts : ['']);
        
        setViewMode('edit');
    }
  };

  const resetForm = () => {
    setVin('');
    setOrigin(null);
    setDestination(null);
    setObservations('');
    setCarModel('');
    setCarColor('');
    setMissingPartsList(['']);
  };

  const handleVinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    const cleaned = val.replace(/[^A-Z0-9]/g, '').slice(0, 17);
    setVin(cleaned);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchQuery(e.target.value.toUpperCase());
  }

  // --- Missing Parts Logic ---
  const handlePartChange = (index: number, value: string) => {
    const newList = [...missingPartsList];
    newList[index] = value;
    setMissingPartsList(newList);
  };

  const addPartField = () => {
    setMissingPartsList([...missingPartsList, '']);
  };

  const removePartField = (index: number) => {
    const newList = missingPartsList.filter((_, i) => i !== index);
    setMissingPartsList(newList.length ? newList : ['']);
  };

  const handleSubmit = async () => {
    if (!selectedSpotId || !vin || !origin || !destination) return;

    if (vin.length < 1) {
        alert("Please enter a VIN");
        return;
    }

    const isEdit = viewMode === 'edit';
    const currentSpot = spots.find(s => s.id === selectedSpotId);

    const missingPartsString = missingPartsList
        .map(p => p.trim())
        .filter(p => p.length > 0)
        .join(';');

    setLoading(true);

    try {
        const payload = {
            id: selectedSpotId,
            is_occupied: true,
            vin,
            origin,
            destination,
            observations,
            car_model: carModel,
            car_color: carColor,
            missing_parts: missingPartsString,
            // Keep original time if editing, else new time
            entry_time: isEdit && currentSpot ? currentSpot.entryTime : Date.now()
        };

        const { error } = await supabase
            .from('parking_spots')
            .upsert(payload);

        if (error) throw error;

        await fetchData(); // Refresh state
        setSelectedSpotId(null);

    } catch (err) {
        console.error(err);
        alert("Failed to save data.");
    } finally {
        setLoading(false);
    }
  };

  const handleExportExcel = () => {
    const headers = [
        'VIN', 
        'Spot ID', 
        'Status',
        'Allocation Time', 
        'Deallocation Time', 
        'Destination', 
        'Origin',
        'Car Model',
        'Color',
        'Missing Parts',
        'Observations'
    ];

    const fmtDate = (ts: number | null | undefined) => ts ? new Date(ts).toLocaleString() : '-';

    const activeRows = spots
        .filter(s => s.isOccupied)
        .map(s => [
            s.vin,
            s.id,
            'Active',
            fmtDate(s.entryTime),
            '-', 
            s.destination,
            s.origin,
            s.carModel,
            s.carColor,
            s.missingParts, 
            s.observations
        ]);

    const historyRows = history.map(h => [
        h.vin,
        h.id,
        'Completed',
        fmtDate(h.entryTime),
        fmtDate(h.exitTime),
        h.destination,
        h.origin,
        h.carModel,
        h.carColor,
        h.missingParts,
        h.observations
    ]);

    const allRows = [...activeRows, ...historyRows];
    
    const ws = XLSX.utils.aoa_to_sheet([headers, ...allRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Full History");
    const fileName = `fastrepair_history_${new Date().toISOString().slice(0,10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const handleRefresh = () => {
      fetchData();
  }

  const getSelectedSpot = () => spots.find(s => s.id === selectedSpotId);

  // --- Search Logic ---
  const isSearchActive = searchQuery.length > 0;
  
  // Helper to check if spot matches VIN (full or partial/last 6)
  const isSpotMatch = (spot: ParkingSpot) => {
      if (!spot.isOccupied || !spot.vin) return false;
      const vin = spot.vin.toUpperCase();
      const query = searchQuery.toUpperCase();
      return vin.includes(query) || vin.endsWith(query); // Covers full or partial suffix match
  };

  // --- Render ---

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans">
      
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-auto sm:h-20 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-start">
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <Car size={24} />
            </div>
            <h1 className="text-xl font-bold text-slate-800">FastRepair <span className="text-indigo-600">Pro</span></h1>
            {loading && <Loader2 className="animate-spin text-indigo-600 ml-2" size={20} />}
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-64 md:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={16} className="text-gray-400"/>
            </div>
            <input 
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search VIN (last 6 digits)..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
            />
            {isSearchActive && (
                <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                >
                    <X size={16} />
                </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-end">
             <button onClick={handleExportExcel} className="text-xs sm:text-sm flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded transition-colors shadow-sm">
                <Download size={16}/> Export .xlsx
             </button>
             <button onClick={handleRefresh} className="text-xs hidden sm:flex items-center gap-1 bg-gray-100 hover:bg-gray-200 text-gray-600 px-3 py-1.5 rounded transition-colors">
                <RefreshCw size={16}/> Sync
             </button>
          </div>
        </div>
      </header>

      {/* Main Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6 flex flex-wrap items-center gap-4 text-sm text-gray-600 bg-white p-4 rounded-lg shadow-sm">
            <span className="font-semibold">Legend:</span>
            <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-green-500"></span> Empty</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-blue-500 animate-pulse"></span> AOFF</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-400"></span> Offline</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-yellow-400"></span> Fast Repair</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-600 animate-pulse"></span> Overdue</div>
        </div>

        {isSearchActive && (
            <div className="mb-4 text-center">
                <span className="inline-block bg-indigo-100 text-indigo-800 px-3 py-1 rounded-full text-sm font-medium">
                    Search Results: {spots.filter(isSpotMatch).length} found
                </span>
            </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {spots.map(spot => {
            const isMatch = isSpotMatch(spot);
            const shouldDim = isSearchActive && !isMatch;
            const shouldHighlight = isSearchActive && isMatch;

            return (
                <ParkingSpotCard 
                key={spot.id} 
                spot={spot} 
                onClick={() => handleSpotClick(spot)} 
                onClear={(e) => handleClearSpot(e, spot.id)}
                isDimmed={shouldDim}
                isHighlighted={shouldHighlight}
                />
            );
          })}
        </div>
      </main>

      {/* Main Modal */}
      <Modal 
        isOpen={selectedSpotId !== null} 
        onClose={() => setSelectedSpotId(null)}
        title={
            viewMode === 'register' ? `Register Vehicle - Spot #${selectedSpotId}` : 
            viewMode === 'edit' ? `Edit Vehicle - Spot #${selectedSpotId}` :
            `Spot #${selectedSpotId} Details`
        }
      >
        {viewMode === 'register' || viewMode === 'edit' ? (
        // --- REGISTER / EDIT FORM ---
        <div className="space-y-4">
          
          {/* VIN */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">VIN Number <span className="text-gray-400 font-normal">(Max 17)</span></label>
            <input 
              type="text" 
              value={vin}
              onChange={handleVinChange}
              placeholder="Enter VIN (Alphanumeric)"
              className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 border p-2 font-mono uppercase"
              autoFocus={viewMode === 'register'}
            />
            <div className="text-xs text-right mt-1 text-gray-400">{vin.length}/17</div>
          </div>

          <div className="grid grid-cols-2 gap-4">
              {/* Car Model */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Car Model</label>
                <select 
                    value={carModel}
                    onChange={(e) => setCarModel(e.target.value)}
                    className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 border p-2 bg-white"
                >
                    <option value="">Select Model</option>
                    {CAR_MODELS.map(model => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
              </div>

              {/* Car Color */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
                <select 
                    value={carColor}
                    onChange={(e) => setCarColor(e.target.value as CarColor)}
                    className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 border p-2 bg-white"
                >
                    <option value="">Select Color</option>
                    {Object.values(CarColor).map(color => (
                        <option key={color} value={color}>{color}</option>
                    ))}
                </select>
              </div>
          </div>

          {/* Origin */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Origin</label>
            <div className="grid grid-cols-2 gap-3">
              {[Origin.PATIO, Origin.FINAL].map((opt) => (
                <div 
                    key={opt}
                    onClick={() => setOrigin(opt)}
                    className={`
                        cursor-pointer border rounded-lg p-2 flex items-center justify-center gap-2 transition-all
                        ${origin === opt ? 'bg-indigo-50 border-indigo-500 text-indigo-700 ring-1 ring-indigo-500' : 'bg-white border-gray-200 hover:bg-gray-50'}
                    `}
                >
                    <div className={`w-3 h-3 rounded-full border flex items-center justify-center ${origin === opt ? 'border-indigo-600' : 'border-gray-400'}`}>
                        {origin === opt && <div className="w-1.5 h-1.5 rounded-full bg-indigo-600" />}
                    </div>
                    <span className="font-medium text-sm">{opt}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Destination */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Destination</label>
            <div className="space-y-2">
               {[
                 { val: Destination.AOFF, label: "AOFF", desc: "Saves time, Spot blinks Blue" },
                 { val: Destination.OFFLINE, label: "Offline", desc: "Car sent to repair" },
                 { val: Destination.FAST_REPAIR, label: "Fast Repair", desc: "1h Timer, Blinks Red if overdue" }
               ].map((opt) => (
                 <div 
                    key={opt.val}
                    onClick={() => setDestination(opt.val)}
                    className={`
                        cursor-pointer border rounded-lg p-2 flex items-start gap-3 transition-all
                        ${destination === opt.val ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500' : 'bg-white border-gray-200 hover:bg-gray-50'}
                    `}
                 >
                    <div className={`mt-1 w-3 h-3 rounded border flex items-center justify-center ${destination === opt.val ? 'bg-indigo-600 border-indigo-600' : 'border-gray-400 bg-white'}`}>
                         {destination === opt.val && <div className="text-white text-[8px] font-bold">✓</div>}
                    </div>
                    <div>
                        <div className={`font-medium text-sm ${destination === opt.val ? 'text-indigo-900' : 'text-gray-900'}`}>{opt.label}</div>
                        <div className="text-[10px] text-gray-500">{opt.desc}</div>
                    </div>
                 </div>
               ))}
            </div>
          </div>

          {/* Missing Parts - Dynamic List */}
          <div>
            <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-gray-700">Missing Parts (Part # / Name)</label>
                <button type="button" onClick={addPartField} className="text-xs flex items-center gap-1 text-indigo-600 hover:text-indigo-800">
                    <Plus size={12} /> Add Part
                </button>
            </div>
            <div className="space-y-2">
                {missingPartsList.map((part, index) => (
                    <div key={index} className="flex gap-2">
                        <input 
                            type="text"
                            value={part}
                            onChange={(e) => handlePartChange(index, e.target.value)}
                            placeholder="e.g. 1234-56 Bumper"
                            className="flex-grow border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 border p-2 text-sm"
                        />
                        {missingPartsList.length > 1 && (
                            <button 
                                type="button" 
                                onClick={() => removePartField(index)}
                                className="text-gray-400 hover:text-red-500 p-2"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                ))}
            </div>
          </div>

          {/* Observations */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Observations</label>
            <textarea 
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Any notes about damage, repair needs, etc."
                className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 border p-2 h-16 resize-none"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex gap-3 pt-4 border-t border-gray-100">
            <Button variant="secondary" onClick={() => setSelectedSpotId(null)} fullWidth>
              Cancel
            </Button>
            <Button 
                variant="primary" 
                onClick={handleSubmit} 
                disabled={!vin || !origin || !destination || loading}
                fullWidth
            >
              {loading ? 'Saving...' : (viewMode === 'edit' ? 'Save Changes' : 'Confirm')}
            </Button>
          </div>
        </div>
        ) : (
        // --- DETAILS VIEW ---
        <div className="space-y-5">
            {getSelectedSpot() && (
                <>
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-2 text-sm">
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">VIN</div>
                        <div className="col-span-2 font-mono font-bold text-base">{getSelectedSpot()?.vin}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">Model/Color</div>
                        <div className="col-span-2 font-medium">
                            {getSelectedSpot()?.carModel || 'N/A'} 
                            {getSelectedSpot()?.carColor && ` • ${getSelectedSpot()?.carColor}`}
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">Origin</div>
                        <div className="col-span-2 font-medium">{getSelectedSpot()?.origin}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">Destination</div>
                        <div className="col-span-2 font-medium flex items-center gap-2">
                            {getSelectedSpot()?.destination}
                            {getSelectedSpot()?.destination === Destination.AOFF && <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"/>}
                            {getSelectedSpot()?.destination === Destination.OFFLINE && <span className="w-2 h-2 rounded-full bg-orange-400"/>}
                            {getSelectedSpot()?.destination === Destination.FAST_REPAIR && <span className="w-2 h-2 rounded-full bg-yellow-400"/>}
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">Entry Time</div>
                        <div className="col-span-2">{new Date(getSelectedSpot()?.entryTime || 0).toLocaleString()}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        <div className="text-gray-500">Missing Parts</div>
                        <div className="col-span-2 font-medium text-red-600">
                            {getSelectedSpot()?.missingParts ? (
                                <ul className="list-disc list-inside">
                                    {getSelectedSpot()?.missingParts?.split(';').map((p, i) => (
                                        <li key={i}>{p}</li>
                                    ))}
                                </ul>
                            ) : 'None'}
                        </div>
                    </div>
                </div>

                <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2"><FileText size={16}/> Observations</h4>
                    <div className="bg-white p-3 rounded-lg border border-gray-200 min-h-[3rem] text-gray-700 text-sm italic">
                        {getSelectedSpot()?.observations || "No observations recorded."}
                    </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-gray-100">
                    <Button variant="secondary" onClick={() => setSelectedSpotId(null)}>
                        Close
                    </Button>
                    <Button 
                        variant="secondary" 
                        onClick={handleEditClick}
                        className="flex-1 flex items-center justify-center gap-2 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                    >
                        <Pencil size={16} /> Edit Info
                    </Button>
                    <Button 
                        variant="danger" 
                        onClick={() => handleClearSpot(null, selectedSpotId!)} 
                        disabled={loading}
                        className="flex-1 flex items-center justify-center gap-2"
                    >
                        {loading ? 'Processing...' : <><Trash2 size={18} /> Deallocate</>}
                    </Button>
                </div>
                </>
            )}
        </div>
        )}
      </Modal>

      {/* Status Bar */}
      <footer className="fixed bottom-0 w-full bg-white border-t border-gray-200 p-2 text-center text-xs text-gray-500 z-30">
          <div className="flex justify-center items-center gap-2">
            <Database size={12} className={loading ? 'text-indigo-600 animate-bounce' : 'text-gray-500'}/>
            <span>{loading ? 'Syncing with Supabase...' : 'Data synced with Supabase'}</span>
          </div>
      </footer>
    </div>
  );
};

export default App;