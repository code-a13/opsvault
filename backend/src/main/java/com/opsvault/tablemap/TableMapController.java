package com.opsvault.tablemap;

import com.opsvault.tablemap.TableMapDto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class TableMapController {

    private final TableMapService tableMapService;

    public TableMapController(TableMapService tableMapService) {
        this.tableMapService = tableMapService;
    }

    @GetMapping("/modules/{moduleId}/tables")
    public List<DbTableResponse> listTablesByModule(@PathVariable Long moduleId) {
        return tableMapService.listTablesByModule(moduleId);
    }

    @GetMapping("/tables")
    public List<DbTableResponse> listAllTables() {
        return tableMapService.listAllTables();
    }

    @PostMapping("/tables")
    @ResponseStatus(HttpStatus.CREATED)
    public DbTableResponse createTable(@Valid @RequestBody DbTableRequest req) {
        return tableMapService.createTable(req);
    }

    @PutMapping("/tables/{id}")
    public DbTableResponse updateTable(@PathVariable Long id, @Valid @RequestBody DbTableRequest req) {
        return tableMapService.updateTable(id, req);
    }

    @DeleteMapping("/tables/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTable(@PathVariable Long id) {
        tableMapService.deleteTable(id);
    }

    @GetMapping("/modules/{moduleId}/mappings")
    public List<MappingResponse> listMappings(@PathVariable Long moduleId,
                                              @RequestParam(required = false) String type) {
        return tableMapService.listMappingsByModule(moduleId, type);
    }

    @PostMapping("/mappings")
    @ResponseStatus(HttpStatus.CREATED)
    public MappingResponse createMapping(@Valid @RequestBody MappingRequest req) {
        return tableMapService.createMapping(req);
    }

    @DeleteMapping("/mappings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMapping(@PathVariable Long id) {
        tableMapService.deleteMapping(id);
    }
}