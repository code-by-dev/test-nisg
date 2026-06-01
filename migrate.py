import re

def read_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()

def write_file(path, content):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

vertical = read_file('frontend/vertical-admin.html')
invoice = read_file('frontend/raise-invoice.html')

def extract_by_id(text, el_id, tag='input'):
    start_idx = text.find('id="' + el_id + '"')
    if start_idx == -1: return ""
    div_start = text.rfind('<div class="form-group', 0, start_idx)
    if div_start == -1: div_start = text.rfind('<div', 0, start_idx)
    
    end_idx = text.find('</div>', start_idx)
    if end_idx != -1:
        return text[div_start:end_idx+6]
    return ""

desc_html = extract_by_id(vertical, 'invDescription')
other_amt_html = extract_by_id(vertical, 'invOtherAmount')
other_amt_desc_html = extract_by_id(vertical, 'invOtherAmountDesc')
remarks_html = extract_by_id(vertical, 'invRemarks')

# Inject fields
admin_fee_start = invoice.find('id="invAdminFeePercent"')
if admin_fee_start != -1:
    admin_fee_div_end = invoice.find('</div>', admin_fee_start)
    if admin_fee_div_end != -1:
        fields_to_inject = f"\n{desc_html}\n{other_amt_html}\n{other_amt_desc_html}\n{remarks_html}\n"
        invoice = invoice[:admin_fee_div_end+6] + fields_to_inject + invoice[admin_fee_div_end+6:]
        print('Injected form fields')

# Extract and Inject Modals
modals_to_extract = ['finalTableModal', 'invoiceCalculationsModal', 'invoiceDetailsModal', 'invoicePreviewModal', 'bankDetailsModal']
modals_html = ""
for modal_id in modals_to_extract:
    start_idx = vertical.find(f'id="{modal_id}"')
    if start_idx != -1:
        div_start = vertical.rfind('<div class="modal"', 0, start_idx)
        if div_start != -1:
            depth = 0
            end_idx = -1
            i = div_start
            while i < len(vertical):
                if vertical.startswith('<div', i): depth += 1
                elif vertical.startswith('</div', i):
                    depth -= 1
                    if depth == 0:
                        end_idx = i + 6
                        break
                i += 1
            if end_idx != -1:
                modals_html += "\n" + vertical[div_start:end_idx] + "\n"
                print(f'Extracted modal: {modal_id}')

if modals_html:
    invoice = invoice.replace('</body>', modals_html + '\n</body>')

# Extract and Inject Scripts
functions_to_extract = [
    'calculateInvoice', 'submitInvoiceRequest', 'previewInvoice', 'renderSubmittedInvoices',
    'toggleInvoiceActionDropdown', 'viewSubmittedTaxInvoice', 'viewSubmittedAnnexure', 'viewSubmittedCalculations',
    'handleDocumentFileChange', 'handleSignatureFileChange', 'formatIndianCurrency', 'numberToIndianWords',
    'openFinalTableModal', 'closeFinalTableModal', 'renderFinalTableMonth', 'nextFinalTableMonth', 'prevFinalTableMonth',
    'calculateModalRowSalary', 'enableModalEditing', 'saveModalChanges', 'checkShowViewFinalTable',
    'updateWorkingDays', 'getDaysInMonthForYear', 'getSelectedMonthsWithYears', 'calculateProRataSalary',
    'initMonthDropdown', 'toggleMonthDropdown', 'getSelectedMonths', 'setSelectedMonths', 'updateMonthDropdownLabel', 'getFormattedInvoiceMonth',
    'openInvoiceDetailsModal', 'closeInvoiceDetailsModal', 'saveInvoiceDetailsModal',
    'openAndEditBankDetails', 'closeBankDetailsModal', 'saveBankDetailsFromModal', 'fillBankFormFields', 'clearBankFormFields', 'handleCityChange', 'handleMainCityChange'
]

def extract_js_function(text, func_name):
    start_match = re.search(r'function\s+' + func_name + r'\s*\(', text)
    if not start_match: return ""
    start_idx = start_match.start()
    brace_idx = text.find('{', start_idx)
    if brace_idx == -1: return ""
    depth = 0
    i = brace_idx
    in_str = False
    str_char = ''
    while i < len(text):
        c = text[i]
        if in_str:
            if c == '\\': i += 1
            elif c == str_char: in_str = False
        elif c in "'\"`":
            in_str = True
            str_char = c
        elif c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return text[start_idx:i+1]
        i += 1
    return ""

extracted_funcs = {}
for fn in functions_to_extract:
    code = extract_js_function(vertical, fn)
    if code:
        extracted_funcs[fn] = code
        print(f'Extracted function: {fn}')

city_match = re.search(r'const\s+CITY_DEFAULTS\s*=\s*{[^}]*};', vertical)
if city_match: extracted_funcs['CITY_DEFAULTS'] = city_match.group(0)

for fn, code in extracted_funcs.items():
    if fn == 'CITY_DEFAULTS': continue
    existing = extract_js_function(invoice, fn)
    if existing:
        invoice = invoice.replace(existing, "")

script_end_idx = invoice.rfind('</script>')
if script_end_idx != -1:
    new_scripts = "\n\n// --- Injected Functions ---\n"
    if 'CITY_DEFAULTS' in extracted_funcs:
        new_scripts += extracted_funcs['CITY_DEFAULTS'] + "\n\n"
    for fn, code in extracted_funcs.items():
        if fn == 'CITY_DEFAULTS': continue
        new_scripts += code + "\n\n"
    invoice = invoice[:script_end_idx] + new_scripts + invoice[script_end_idx:]

write_file('frontend/raise-invoice.html', invoice)
print('Migration completed.')
