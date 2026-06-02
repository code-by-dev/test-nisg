p = 'frontend/raise-invoice.html'
with open(p, 'r', encoding='utf-8') as f:
    s = f.read()

start_marker = '<div class="form-group">\n            <label>Vertical User</label>'
end_marker = '</form>\n      </div><!-- /sectionCreate -->'

si = s.find(start_marker)
if si == -1:
    print('Start marker not found')
else:
    ei = s.find(end_marker, si)
    if ei == -1:
        print('End marker not found')
    else:
        ei += len(end_marker)
        new = s[:si] + s[ei:]
        with open(p, 'w', encoding='utf-8') as f:
            f.write(new)
        print('Removed embedded sectionCreate block')
