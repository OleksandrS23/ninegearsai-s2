import numpy as np
import pandas as pd
from typing import List, Dict, Any, Optional
import os
import joblib

def calculate_criteria_weights(vals: List[float], soft_pref_count: int = 0) -> np.ndarray:
    """
    Calculates weights from a list of priority values.
    If soft_pref_count > 0, adds equal weighting for soft preference pseudo-columns.
    """
    if not vals:
        return np.array([])
        
    # Baseline weights from the sliders
    base_weights = np.array(vals) / sum(vals)
    
    if soft_pref_count == 0:
        return base_weights
        
    # We allocate a portion of the "total weight" to soft preferences.
    # Let's say soft preferences as a whole are as important as the top slider.
    # We'll give 30% of total weight to soft preferences, shared among them.
    soft_weight_total = 0.3
    adjusted_base_weights = base_weights * (1 - soft_weight_total)
    
    soft_weights = np.full(soft_pref_count, soft_weight_total / soft_pref_count)
    
    return np.concatenate([adjusted_base_weights, soft_weights])

def topsis_ranking(df: pd.DataFrame, weights: np.ndarray, impacts: List[str]) -> pd.Series:
    """
    Implementation of the TOPSIS algorithm.
    """
    # Normalization (Vector normalization)
    # Handle cases where column sum of squares is zero to avoid division by zero
    norm_df = df / np.sqrt((df**2).sum()).replace(0, 1)
    
    # Weighted Matrix
    weighted_df = norm_df.multiply(weights, axis=1)
    
    # Positive and Negative Ideals
    ideal_best = []
    ideal_worst = []
    
    for i, impact in enumerate(impacts):
        if impact == '+':
            ideal_best.append(weighted_df.iloc[:, i].max())
            ideal_worst.append(weighted_df.iloc[:, i].min())
        else:
            ideal_best.append(weighted_df.iloc[:, i].min())
            ideal_worst.append(weighted_df.iloc[:, i].max())
            
    # Distances to Ideals
    dist_best = np.sqrt(((weighted_df - ideal_best)**2).sum(axis=1))
    dist_worst = np.sqrt(((weighted_df - ideal_worst)**2).sum(axis=1))
    
    # Relative proximity score
    # Score = d- / (d+ + d-)
    score = dist_worst / (dist_best + dist_worst + 1e-10) # epsilon to avoid division by zero
    return score

class PricePredictor:
    def __init__(self, model_path: str, transformer_path: str = None):
        self.model_path = model_path
        self.model = None
        self.transformer = None # For encoders/scaler
        
        if os.path.exists(model_path):
            try:
                self.model = joblib.load(model_path)
                print(f"Model loaded from {model_path}")
            except Exception as e:
                print(f"Error loading model: {e}")
        
        if transformer_path and os.path.exists(transformer_path):
            try:
                self.transformer = joblib.load(transformer_path)
                print(f"Transformer loaded from {transformer_path}")
            except Exception as e:
                print(f"Error loading transformer: {e}")
            
    def predict(self, car_data: dict) -> float:
        """
        Predicts price using the pipeline if available, otherwise uses a depreciation fallback.
        """
        msrp = car_data.get('MSRP', 0)
        
        # Fallback if no model loaded
        if self.model is None and (not isinstance(self.transformer, dict) or 'model' not in self.transformer):
            return self._fallback_prediction(car_data)

        try:
            import datetime
            curr_year = datetime.datetime.now().year
            
            # 1. Pipeline Prep
            pipeline = self.model if isinstance(self.model, dict) else self.transformer
            model = pipeline.get('model')
            scaler = pipeline.get('scaler')
            encoder_final = pipeline.get('encoder_final')
            target_encoder = pipeline.get('target_encoder')

            if not model:
                return self._fallback_prediction(car_data)

            # 2. Extract Base Features (Already normalized in data_cleaned.csv)
            # The notebook now produces manufacturer, model, transmission, fuel, drive, type, cylinders
            make = car_data.get('manufacturer', car_data.get('Make', '')).lower()
            model_name = car_data.get('model', car_data.get('Model', '')).lower()
            year = car_data.get('Year', curr_year)
            cylinders = car_data.get('cylinders', car_data.get('Engine Cylinders', 4))
            odometer = car_data.get('odometer', 50000)
            title = (car_data.get('title_status') or 'clean').lower()
            size = (car_data.get('Vehicle Size') or car_data.get('size') or 'mid-size').lower()
            v_type = (car_data.get('type') or 'sedan') # Should be already title-cased or correct label
            color = (car_data.get('paint_color') or 'white').lower()
            condition = (car_data.get('condition') or 'good').lower()
            transmission = (car_data.get('transmission') or 'automatic').lower()
            fuel = (car_data.get('fuel') or 'gas').lower()
            drive = (car_data.get('drive') or 'fwd').lower()

            # 3. Handle Derived/Encoded Marketplace Logic from Notebook
            age = curr_year - year
            
            # Notebook cleaning: "excellent" -> "good", "new" -> "like new"
            clean_condition = condition
            if clean_condition == 'excellent': clean_condition = 'good'
            if clean_condition == 'new': clean_condition = 'like new'

            # Ordinal mapping (based on notebook)
            cond_map = {
                "like new": 4,
                "good": 3,
                "fair": 2,
                "salvage": 1
            }
            cond_ordinal = cond_map.get(clean_condition, 3)
            
            # size_map from notebook: {'compact': 1, 'mid-size': 2, 'full-size': 3}
            # Note: the input 'size' from car_data might be 'Midsize' or 'Compact' etc.
            size_map = {"compact": 1, "mid-size": 2, "full-size": 3, "sub-compact": 1} # reasonable defaults
            size_key = size.lower().replace(" ", "-")
            size_numeric = size_map.get(size_key, 2) # Default to mid-size if unknown

            # Create the exact DataFrame expected by Binary Encoder
            X = pd.DataFrame([{
                'manufacturer': make,
                'model': model_name,
                'cylinders': cylinders,
                'odometer': odometer,
                'title_status': title,
                'size': size_numeric,
                'type': v_type,
                'paint_color': color,
                'condition_is_missing': 0,
                'condition_ordinal': cond_ordinal,
                'age': age,
                'transmission_manual': 1 if transmission == 'manual' else 0,
                'transmission_other': 1 if transmission == 'other' else 0,
                'fuel_electric': 1 if fuel == 'electric' else 0,
                'fuel_gas': 1 if fuel == 'gas' else 0,
                'fuel_hybrid': 1 if fuel == 'hybrid' else 0,
                'fuel_other': 1 if fuel == 'other' else 0,
                'drive_fwd': 1 if drive == 'fwd' else 0,
                'drive_rwd': 1 if drive == 'rwd' else 0,
                'condition_good': 1 if clean_condition == 'good' else 0,
                'condition_like new': 1 if clean_condition == 'like new' else 0,
                'condition_salvage': 1 if clean_condition == 'salvage' else 0
            }])

            # 4. Pipeline Execution
            if encoder_final:
                # Ensure all columns are present and in correct order
                missing = [c for c in encoder_final.feature_names_in_ if c not in X.columns]
                for m in missing:
                    X[m] = 0 # Dummy for missing one-hot or other numeric
                
                X = X[encoder_final.feature_names_in_]
                
                print(f"DEBUG: X shape before transform: {X.shape}")
                print(f"DEBUG: X columns: {X.columns.tolist()}")

                X = encoder_final.transform(X)
            
            if target_encoder:
                # Target encoder was fitted on the binary encoder's output in the notebook
                X = target_encoder.transform(X)
            
            # CRITICAL: Strip any remaining non-numeric columns 
            X = X.select_dtypes(include=['number'])
            
            # The encoder might have added 'price' as a dummy if it was in its training set.
            # We must remove it before the scaler/model which expects exactly 30 features.
            if 'price' in X.columns:
                X = X.drop(columns=['price'])
            
            print(f"DEBUG: Final X shape for scaler/model: {X.shape}")
            
            # Print all values being sent to the model (for the first row)
            feature_dict = X.iloc[0].to_dict()
            print("--- FEATURES SENT TO MODEL ---")
            for col, val in feature_dict.items():
                print(f"  {col}: {val}")
            print("------------------------------")

            # Convert to numpy to avoid "feature names" warnings
            X_data = X.values

            # The model was trained on the output of target_encoder
            if scaler:
                X_scaled = scaler.transform(X_data)
                pred = model.predict(X_scaled)
            else:
                pred = model.predict(X_data)

            # If prediction is absurdly low or high relative to MSRP, 
            # we might want to check, but for now return pure ML result
            return float(pred[0])

        except Exception as e:
            print(f"Prediction logic error: {e}")
            return self._fallback_prediction(car_data)

    def _fallback_prediction(self, car_data: dict) -> float:
        msrp = car_data.get('MSRP', 0)
        age = car_data.get('Age', 0)
        depreciation = 0.08 
        predicted = msrp * (1 - (age * depreciation))
        return max(predicted, msrp * 0.3)

from typing import Optional, List
def preprocess_for_topsis(
    pool: pd.DataFrame, 
    profile: str, 
    price_pref: str, 
    custom_impacts: Optional[List[str]] = None,
    soft_preferences: Optional[Dict[str, Any]] = None
):
    """
    Derived features and impacts based on user profile. 
    Allows overriding impacts and adding soft preferences as pseudo-columns.
    """
    if profile == 'User Normal':
        target_cols = ['MSRP', 'Age', 'Highway_MPG_Rating', 'Engine HP']
        price_impact = '-' if price_pref == 'Melhor negócio' else '+'
        impacts = [price_impact, '-', '+', '+']  # HP is typically + for normal users who want power
    else:
        target_cols = ['MSRP', 'Highway_MPG_Rating', 'City_MPG_Rating', 'Age', 'Engine HP']
        impacts = ['-', '+', '+', '-', '+']

    # Override impacts if provided
    if custom_impacts and len(custom_impacts) == len(target_cols):
        impacts = custom_impacts

    # Handle Soft Preferences
    # Map frontend keys to dataset columns
    key_map = {
        'make': 'manufacturer',
        'style': 'type',
        'size': 'Vehicle Size',
        'transmission': 'transmission',
        'doors': 'Number of Doors',
        'electric': 'Is_Electric',
        'luxury': 'Is_Luxury',
        'drive': 'drive'
    }

    if soft_preferences:
        for col, pref_values in soft_preferences.items():
            if not pref_values or pref_values == 'Todos':
                continue
            
            # Map key to actual column name
            ds_col = key_map.get(col, col)
            
            pref_col_name = f"pref_{col}"
            
            # Convert single value to list for uniform handling
            if not isinstance(pref_values, list):
                pref_values = [pref_values]
            
            # Logical matching: 1.0 -> 0.7 -> 0.4 based on index, 0.1 for mismatch
            # We use lower() for comparison if it's a string column
            if ds_col in pool.columns:
                if pool[ds_col].dtype == object:
                    # Categorical with Ordinal Scoring
                    prefs_lower = [str(p).lower() for p in pref_values]
                    
                    def score_categorical(x):
                        try:
                            val_lower = str(x).lower()
                            if val_lower in prefs_lower:
                                idx = prefs_lower.index(val_lower)
                                return max(0.1, 1.0 - (idx * 0.3))
                            return 0.1
                        except:
                            return 0.1
                            
                    pool[pref_col_name] = pool[ds_col].apply(score_categorical)
                else:
                    # Boolean or numeric match with Ordinal Scoring
                    def score_numeric(x):
                        # Simple match for lists
                        if x in pref_values or str(x) in pref_values:
                            # Try to find index either way
                            try:
                                if x in pref_values:
                                    idx = pref_values.index(x)
                                else:
                                    idx = pref_values.index(str(x))
                                return max(0.1, 1.0 - (idx * 0.3))
                            except:
                                return 1.0 # Default match
                        return 0.1
                        
                    pool[pref_col_name] = pool[ds_col].apply(score_numeric)
                
                target_cols.append(pref_col_name)
                impacts.append('+') # We always want to maximize preference matches

    return target_cols, impacts
