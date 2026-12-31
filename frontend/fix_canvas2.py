import re

with open('src/components/world/WorldCanvas.tsx', 'r') as f:
    content = f.read()

# Find the PostProcessing component start
pp_start = content.find('const PostProcessing: React.FC<{ quality: string }> = ({ quality }) => {')
if pp_start == -1:
    print("ERROR: Could not find PostProcessing start")
    exit(1)

# Find the end of the function (return null; })
func_end = content.find('return null;\n}', pp_start)
if func_end == -1:
    print("ERROR: Could not find function end")
    exit(1)

# Find the component end (};)
comp_end = content.find('};', func_end)
if comp_end == -1:
    print("ERROR: Could not find component end")
    exit(1)

# Find the next component (Lighting)
lighting_start = content.find('const Lighting:', pp_start)
if lighting_start == -1:
    # Try alternative
    lighting_start = content.find('const Lighting:', pp_start)

# The orphaned code is between func_end and lighting_start (or end of file)
orphan_start = func_end + len('return null;\n}')
orphan_end = lighting_start if lighting_start != -1 else len(content)

# Extract the orphaned code
orphan_code = content[orphan_start:lighting_start if lighting_start != -1 else len(content)]

print(f"Orphan code length: {len(orphan_code)}")
print(f"First 200 chars of orphan: {orphan_code[:200]}")

# Now reconstruct the content:
# 1. Everything before the PostProcessing component
# 2. The PostProcessing component with the orphan code moved inside
# 3. The rest of the file

# The PostProcessing component should have the orphan code inside, before "return null; }"
# We need to insert the orphan code before "return null; }"

before_pp = content[:pp_start]
pp_header = content[pp_start:pp_start + len('const PostProcessing: React.FC<{ quality: string }> = ({ quality }) => {')]
pp_body_start = pp_start + len('const PostProcessing: React.FC<{ quality: string }> = ({ quality }) => {')
pp_body_end = func_end  # This is where "return null;\n}" starts

# The current body (before the orphaned code)
current_body = content[pp_body_start:func_end]

# The orphaned code that should be inside
orphan_code = content[orphan_start:lighting_start if lighting_start != -1 else len(content)]

# New PostProcessing component
new_pp = pp_header + '\n' + current_body + '\n' + orphan_code + '  return null;\n}'

# Reconstruct the file
new_content = before_pp + new_pp + ';\n\n' + content[lighting_start:] if lighting_start != -1 else before_pp + new_pp + ';'

# Write the fixed content
with open('src/components/world/WorldCanvas.tsx', 'w') as f:
    f.write(new_content)

print("Fixed PostProcessing component")