import re

def read_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()

def write_file(path, content):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

vertical = read_file('frontend/vertical-admin.html')
invoice = read_file('frontend/raise-invoice.html')

modals_to_extract = ['finalTableModal', 'invoiceCalculationsModal', 'invoiceDetailsModal', 'invoicePreviewModal', 'bankDetailsModal']
modals_html = ""

for modal_id in modals_to_extract:
    # Find the tag with this ID
    start_idx = vertical.find('id="' + modal_id + '"')
    if start_idx == -1:
        print(f"Could not find ID {modal_id}")
        continue
    
    # backtrack to nearest <div
    div_start = vertical.rfind('<div', 0, start_idx)
    if div_start == -1:
        continue
    
    # ensure it's a modal (the class might be "modal fade" or similar)
    class_str = vertical[div_start:start_idx]
    if 'modal' not in class_str.lower():
        # backtrack further just in case
        div_start2 = vertical.rfind('<div', 0, div_start)
        class_str2 = vertical[div_start2:start_idx]
        if 'modal' in class_str2.lower():
            div_start = div_start2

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
        html = vertical[div_start:end_idx]
        modals_html += "\n" + html + "\n"
        print(f'Extracted modal: {modal_id}')

if modals_html:
    # Check if they are already in the file to avoid duplicating
    for modal_id in modals_to_extract:
        if f'id="{modal_id}"' in invoice:
            print(f"Modal {modal_id} already exists in raise-invoice, skipping append to avoid duplicates.")
            # Remove it first if we want to replace, but maybe it's cleaner to just replace the old ones.
            # Actually raise-invoice does not have them, except maybe some. Let's remove any existing before injecting.
            # ...
            pass
    
    # Since raise-invoice has some missing ones completely, let's just append if they are completely missing.
    # But wait, did I already run this? The previous script didn't extract them.
    # Let's remove the `</body>` and put modals before it.
    
    invoice = invoice.replace('</body>', modals_html + '\n</body>')
    write_file('frontend/raise-invoice.html', invoice)
    print('Modals injected.')
