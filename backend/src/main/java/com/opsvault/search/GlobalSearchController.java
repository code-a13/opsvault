package com.opsvault.search;

import com.opsvault.search.SearchDto.SearchResponse;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/search")
public class GlobalSearchController {

    private final GlobalSearchService searchService;

    public GlobalSearchController(GlobalSearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping
    public SearchResponse search(@RequestParam(name = "q", defaultValue = "") String q) {
        return searchService.search(q);
    }
}