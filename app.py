"""Streamlit host for Redline. Run with streamlit run app.py."""
from pathlib import Path

import streamlit as st
from streamlit.components.v1 import declare_component

from engineering import catalog, validate_run

st.set_page_config(page_title="Redline • Thermal Racing Lab", page_icon="🏎️",
                   layout="wide", initial_sidebar_state="collapsed")
st.markdown("""
<style>
#MainMenu, header[data-testid="stHeader"], footer, [data-testid="stToolbar"] {display:none}
.stApp, [data-testid="stAppViewContainer"] {background:#0d0f12}
.stMainBlockContainer,.block-container {max-width:none!important;padding:0!important}
[data-testid="stMain"] {overflow:hidden}
div[data-testid="stVerticalBlock"] {gap:0}
div[data-testid="stElementContainer"]:has(iframe) {position:fixed; inset:0; z-index:50}
iframe[title$="redline"] {height:100vh!important;height:100dvh!important;width:100%!important;display:block;border:none}
</style>""", unsafe_allow_html=True)

# Give returning browsers a fresh asset URL for the new motion behavior.
race_lab = declare_component("v2_redline", path=str(Path(__file__).with_name("game")))
data = catalog()
event = race_lab(catalog=data, audit=st.session_state.get("audit"), key="redline-lab", default=None)
if isinstance(event, dict) and event.get("id") != st.session_state.get("last_event"):
    try:
        st.session_state.audit = validate_run(data, event)
    except (KeyError, TypeError, ValueError, OverflowError):
        st.session_state.audit = {"id": str(event.get("id", ""))[:60], "invalid": True}
    st.session_state.last_event = event.get("id")
    st.rerun()
